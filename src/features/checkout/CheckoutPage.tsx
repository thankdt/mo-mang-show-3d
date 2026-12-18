import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  CreditCard,
  Info,
  QrCode,
  ShieldCheck,
  Tag,
  Wallet,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { ThemeToggle2D } from '@/components/ui/ThemeToggle2D';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import {
  computeOrderPricing,
  formatCountdown,
  formatVnd,
  validateCustomerInfo,
} from '@/features/booking-2d/bookingSelectors';
import { TIER_DESIGN_2D } from '@/features/booking-2d/designTokens2D';
import { navigateTo, replaceRoute, ROUTES } from '@/router/useAppRouter';
import { useVenueStore } from '@/store/useVenueStore';
import type { CheckoutCustomer, CheckoutStep } from '@/types/venue';
import { assetUrl } from '@/utils/assetUrl';

interface CheckoutPageProps {
  step: CheckoutStep;
}

export function CheckoutPage({ step }: CheckoutPageProps) {
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const holdExpiresAt = useVenueStore((s) => s.holdExpiresAt);
  const appliedVoucher = useVenueStore((s) => s.appliedVoucher);
  const checkoutCustomer = useVenueStore((s) => s.checkoutCustomer);

  const clearCart = useVenueStore((s) => s.clearCart);
  const setToast = useVenueStore((s) => s.setToast);
  const applyVoucherCode = useVenueStore((s) => s.applyVoucherCode);
  const setCheckoutCustomer = useVenueStore((s) => s.setCheckoutCustomer);
  const completeDemoCheckout = useVenueStore((s) => s.completeDemoCheckout);

  const activeShow = useMemo(
    () => DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0],
    [selectedShowId]
  );

  // Guard so completing checkout and clearing cartSeatIds never hijacks confirmation navigation
  const completedOrderCodeRef = useRef<string | null>(null);
  const submitLockRef = useRef(false);

  const [now, setNow] = useState(() => Date.now());

  // Customer info state (strictly empty strings by default; hydrates if returning from payment step)
  const [name, setName] = useState(() => checkoutCustomer?.name ?? '');
  const [phone, setPhone] = useState(() => checkoutCustomer?.phone ?? '');
  const [email, setEmail] = useState(() => checkoutCustomer?.email ?? '');
  const [paymentMethod, setPaymentMethod] = useState<CheckoutCustomer['paymentMethod']>(
    () => checkoutCustomer?.paymentMethod ?? 'qr-demo'
  );
  const [touched, setTouched] = useState<{ name?: boolean; phone?: boolean; email?: boolean }>({});

  // Voucher state
  const [voucherInput, setVoucherInput] = useState(() => appliedVoucher ?? '');
  const [voucherMsg, setVoucherMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Payment step state
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Hydrate form fields if checkoutCustomer exists when returning to info step
  useEffect(() => {
    if (step === 'info' && checkoutCustomer) {
      setName((prev) => prev || checkoutCustomer.name);
      setPhone((prev) => prev || checkoutCustomer.phone);
      setEmail((prev) => prev || checkoutCustomer.email);
      setPaymentMethod(checkoutCustomer.paymentMethod);
    }
  }, [step, checkoutCustomer]);

  // Empty-cart guard
  useEffect(() => {
    if (cartSeatIds.length === 0 && !completedOrderCodeRef.current) {
      replaceRoute(ROUTES.seatSelection(activeShow.slug));
    }
  }, [cartSeatIds.length, activeShow.slug]);

  // Direct-step guard for #/checkout/payment
  useEffect(() => {
    if (step !== 'payment' || cartSeatIds.length === 0 || completedOrderCodeRef.current) {
      return;
    }
    if (!checkoutCustomer || !validateCustomerInfo(checkoutCustomer).valid) {
      replaceRoute(ROUTES.checkoutInfo());
    }
  }, [step, cartSeatIds.length, checkoutCustomer]);

  // Live hold countdown + expiry guard
  useEffect(() => {
    if (!holdExpiresAt || cartSeatIds.length === 0) return;

    const checkExpiry = () => {
      const current = Date.now();
      setNow(current);
      if (current >= holdExpiresAt && !completedOrderCodeRef.current) {
        void clearCart();
        setToast('Hết thời gian giữ ghế, vui lòng chọn lại vị trí.');
        replaceRoute(ROUTES.seatSelection(activeShow.slug));
      }
    };

    checkExpiry();
    const timer = window.setInterval(checkExpiry, 1000);
    return () => window.clearInterval(timer);
  }, [holdExpiresAt, cartSeatIds.length, clearCart, setToast, activeShow.slug]);

  const pricing = useMemo(
    () => computeOrderPricing(cartSeatIds, activeShow, appliedVoucher),
    [cartSeatIds, activeShow, appliedVoucher]
  );

  const validation = useMemo(
    () => validateCustomerInfo({ name, phone, email }),
    [name, phone, email]
  );

  const remainingMs = holdExpiresAt ? Math.max(0, holdExpiresAt - now) : 0;
  const isHoldUrgent = holdExpiresAt !== null && remainingMs <= 120_000;

  const demoReferenceCode = useMemo(() => {
    const slugTag = activeShow.slug.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
    const seatsTag = cartSeatIds.join('-').toUpperCase();
    return `DEMO-${slugTag}-${seatsTag}`;
  }, [activeShow.slug, cartSeatIds]);

  const qrPayload = useMemo(
    () =>
      JSON.stringify({
        type: 'MO_MANG_SHOW_DEMO_PAYMENT',
        ref: demoReferenceCode,
        showId: activeShow.id,
        showSlug: activeShow.slug,
        seats: cartSeatIds,
        amountVnd: pricing.finalTotal,
        method: checkoutCustomer?.paymentMethod ?? paymentMethod,
        demo: true,
      }),
    [demoReferenceCode, activeShow.id, activeShow.slug, cartSeatIds, pricing.finalTotal, checkoutCustomer?.paymentMethod, paymentMethod]
  );

  useEffect(() => {
    if (step !== 'payment' || cartSeatIds.length === 0) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(qrPayload, {
      width: 224,
      margin: 2,
      color: { dark: '#18181B', light: '#FFFFFF' },
    }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [step, cartSeatIds.length, qrPayload]);

  const handleApplyVoucher = () => {
    const res = applyVoucherCode(voucherInput);
    setVoucherMsg({ ok: res.ok, text: res.message });
  };

  const handleRemoveVoucher = () => {
    const res = applyVoucherCode(null);
    setVoucherInput('');
    setVoucherMsg({ ok: true, text: res.message });
  };

  const handleProceedToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, phone: true, email: true });
    if (!validation.valid) return;

    setCheckoutCustomer({
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      paymentMethod,
    });
    navigateTo(ROUTES.checkoutPayment());
  };

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(demoReferenceCode);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const handleCompleteDemoOrder = async () => {
    if (submitLockRef.current || submitting || cartSeatIds.length === 0) return;

    const customer = checkoutCustomer ?? {
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      paymentMethod,
    };

    if (!validateCustomerInfo(customer).valid) {
      replaceRoute(ROUTES.checkoutInfo());
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    completedOrderCodeRef.current = 'pending';

    const res = await completeDemoCheckout({
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
    });

    if (res.ok && res.order) {
      completedOrderCodeRef.current = res.order.orderCode;
      replaceRoute(ROUTES.confirmation(res.order.orderCode));
      return;
    }

    completedOrderCodeRef.current = null;
    submitLockRef.current = false;
    setSubmitting(false);
    setSubmitError(res.error || 'Không thể hoàn tất đặt vé mẫu. Vui lòng thử lại.');
  };

  const handleBack = () => {
    if (step === 'payment') {
      navigateTo(ROUTES.checkoutInfo());
    } else {
      navigateTo(ROUTES.seatSelection(activeShow.slug));
    }
  };

  if (cartSeatIds.length === 0 && !completedOrderCodeRef.current) {
    return null;
  }

  return (
    <div className="min-h-[100dvh] bg-[#27272A] text-white flex flex-col">
      {/* Compact 64px Checkout Header */}
      <header className="sticky top-0 z-30 h-16 bg-[#18181B] border-b border-[#48484E] shrink-0">
        <div className="max-w-[1280px] mx-auto h-full px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              className="h-10 px-3 rounded-[8px] bg-[#38383D] hover:bg-[#424247] border border-[#48484E] text-[13px] font-semibold text-white inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#B8B8C0]" />
              <span>Quay lại</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo(ROUTES.home())}
              className="hidden sm:inline-flex items-center shrink-0 cursor-pointer"
              aria-label="Về trang chủ Mơ Màng Show"
            >
              <MoMangLogo compact tone="light" />
            </button>
          </div>

          {/* 3-Step Progress */}
          <nav
            aria-label="Tiến trình đặt vé"
            className="hidden md:flex items-center gap-2 lg:gap-3 text-xs min-w-0"
          >
            <div className="inline-flex items-center gap-1.5 text-[#2DC275] font-semibold whitespace-nowrap">
              <span className="w-5 h-5 rounded-full bg-[#2DC275] text-[#18181B] flex items-center justify-center shrink-0">
                <Check className="w-3 h-3 stroke-[2.8]" />
              </span>
              <span>1. Chọn vé</span>
            </div>
            <span className="w-6 lg:w-10 h-px bg-[#4B4B50] shrink-0" />
            <div
              className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${
                step === 'info' ? 'text-[#2DC275]' : 'text-[#2DC275]'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                  step === 'payment'
                    ? 'bg-[#2DC275] text-[#18181B]'
                    : 'bg-[#2DC275] text-[#18181B]'
                }`}
              >
                {step === 'payment' ? <Check className="w-3 h-3 stroke-[2.8]" /> : '2'}
              </span>
              <span>2. Thông tin đặt vé</span>
            </div>
            <span className="w-6 lg:w-10 h-px bg-[#4B4B50] shrink-0" />
            <div
              className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${
                step === 'payment' ? 'text-[#2DC275]' : 'text-[#92929D]'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                  step === 'payment'
                    ? 'bg-[#2DC275] text-[#18181B]'
                    : 'bg-[#38383D] border border-[#48484E] text-[#B8B8C0]'
                }`}
              >
                3
              </span>
              <span>3. Thanh toán</span>
            </div>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle2D variant="surface" />

            {/* Hold Countdown Timer */}
            {holdExpiresAt !== null && (
              <div
                className={`inline-flex items-center gap-2 px-3 h-10 rounded-[8px] border text-xs font-semibold shrink-0 tabular-nums ${
                  isHoldUrgent
                    ? 'bg-[#FF5757]/15 border-[#FF5757]/50 text-[#FF5757]'
                    : 'bg-[#FFB547]/15 border-[#FFB547]/45 text-[#FFB547]'
                }`}
                title="Thời gian giữ ghế"
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline font-medium">Giữ ghế:</span>
                <span className="font-mono font-bold text-[13.5px]">
                  {formatCountdown(remainingMs)}
                </span>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Compact Stepper */}
      <div className="md:hidden bg-[#18181B]/70 border-b border-[#48484E] px-4 py-2.5">
        <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold">
          <span className="text-[#2DC275] inline-flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> Chọn vé
          </span>
          <span className="text-[#4B4B50]">/</span>
          <span className={step === 'info' ? 'text-[#2DC275]' : 'text-[#B8B8C0]'}>
            2. Thông tin
          </span>
          <span className="text-[#4B4B50]">/</span>
          <span className={step === 'payment' ? 'text-[#2DC275]' : 'text-[#92929D]'}>
            3. Thanh toán
          </span>
        </div>
      </div>

      {/* Main Two-Column Checkout Content */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 lg:px-6 py-6 lg:py-8">
        <div className="lg:grid lg:grid-cols-12 gap-6 items-start space-y-6 lg:space-y-0">
          {/* Left Column */}
          <div className="lg:col-span-7 space-y-5">
            {step === 'info' ? (
              <form onSubmit={handleProceedToPayment} noValidate className="space-y-5">
                {/* Customer Information Card */}
                <section className="bg-[#38383D] border border-[#48484E] rounded-[10px] p-5 sm:p-6 space-y-5">
                  <div>
                    <h1 className="text-[20px] sm:text-[22px] font-bold text-white leading-tight">
                      Thông tin nhận vé điện tử
                    </h1>
                    <p className="text-[13.5px] text-[#B8B8C0] mt-1">
                      Vé điện tử QR sẽ được tạo theo thông tin bạn cung cấp bên dưới.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label
                        htmlFor="checkout-name"
                        className="block text-[13.5px] font-semibold text-white mb-1.5"
                      >
                        Họ và tên <span className="text-[#FF5757]">*</span>
                      </label>
                      <input
                        id="checkout-name"
                        name="customerName"
                        type="text"
                        autoComplete="name"
                        value={name}
                        onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Nhập họ và tên người nhận vé"
                        aria-invalid={Boolean(touched.name && validation.errors.name)}
                        className={`w-full h-12 tb-input rounded-[8px] px-3.5 text-[14px] ${
                          touched.name && validation.errors.name
                            ? 'border-[#FF5757] focus:border-[#FF5757]'
                            : ''
                        }`}
                      />
                      {touched.name && validation.errors.name && (
                        <p className="mt-1.5 text-xs font-medium text-[#FF7A7A]" role="alert">
                          {validation.errors.name}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="checkout-phone"
                          className="block text-[13.5px] font-semibold text-white mb-1.5"
                        >
                          Số điện thoại <span className="text-[#FF5757]">*</span>
                        </label>
                        <input
                          id="checkout-phone"
                          name="customerPhone"
                          type="tel"
                          autoComplete="tel"
                          value={phone}
                          onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="Ví dụ: 0912345678"
                          aria-invalid={Boolean(touched.phone && validation.errors.phone)}
                          className={`w-full h-12 tb-input rounded-[8px] px-3.5 text-[14px] tabular-nums ${
                            touched.phone && validation.errors.phone
                              ? 'border-[#FF5757] focus:border-[#FF5757]'
                              : ''
                          }`}
                        />
                        {touched.phone && validation.errors.phone && (
                          <p className="mt-1.5 text-xs font-medium text-[#FF7A7A]" role="alert">
                            {validation.errors.phone}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="checkout-email"
                          className="block text-[13.5px] font-semibold text-white mb-1.5"
                        >
                          Email nhận vé điện tử <span className="text-[#FF5757]">*</span>
                        </label>
                        <input
                          id="checkout-email"
                          name="customerEmail"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Ví dụ: ten@email.com"
                          aria-invalid={Boolean(touched.email && validation.errors.email)}
                          className={`w-full h-12 tb-input rounded-[8px] px-3.5 text-[14px] ${
                            touched.email && validation.errors.email
                              ? 'border-[#FF5757] focus:border-[#FF5757]'
                              : ''
                          }`}
                        />
                        {touched.email && validation.errors.email && (
                          <p className="mt-1.5 text-xs font-medium text-[#FF7A7A]" role="alert">
                            {validation.errors.email}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </section>

                {/* Promo Code Card */}
                <section className="bg-[#38383D] border border-[#48484E] rounded-[10px] p-5 sm:p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Tag className="w-4 h-4 text-[#2DC275]" />
                      <h2 className="text-[16px] font-bold text-white">Mã ưu đãi</h2>
                    </div>
                    {appliedVoucher && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#2DC275]/15 border border-[#2DC275]/40 text-[#2DC275] text-xs font-semibold">
                        {appliedVoucher}
                      </span>
                    )}
                  </div>

                  <div className="flex gap-2.5">
                    <input
                      id="checkout-voucher"
                      name="voucherCode"
                      type="text"
                      value={voucherInput}
                      disabled={Boolean(appliedVoucher)}
                      onChange={(e) => setVoucherInput(e.target.value)}
                      placeholder="Nhập mã: MOMANG10, TAMDAO50K, VVIP2026"
                      className="flex-1 h-11 tb-input rounded-[8px] px-3.5 text-[13.5px] uppercase disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                    {appliedVoucher ? (
                      <button
                        type="button"
                        onClick={handleRemoveVoucher}
                        className="h-11 px-4 rounded-[8px] tb-btn-secondary text-[13px] font-semibold shrink-0 cursor-pointer"
                      >
                        Gỡ mã
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleApplyVoucher}
                        className="h-11 px-5 rounded-[8px] tb-btn-secondary text-[13px] font-semibold shrink-0 cursor-pointer"
                      >
                        Áp dụng
                      </button>
                    )}
                  </div>

                  {voucherMsg && (
                    <p
                      className={`text-xs font-medium ${
                        voucherMsg.ok ? 'text-[#2DC275]' : 'text-[#FF7A7A]'
                      }`}
                    >
                      {voucherMsg.text}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11.5px] text-[#B8B8C0]">
                    <span>Mã dùng thử:</span>
                    {(['MOMANG10', 'TAMDAO50K', 'VVIP2026'] as const).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          setVoucherInput(code);
                          const res = applyVoucherCode(code);
                          setVoucherMsg({ ok: res.ok, text: res.message });
                        }}
                        className="px-2 py-0.5 rounded-[6px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] text-white font-semibold transition cursor-pointer"
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Payment Method Selector */}
                <section className="bg-[#38383D] border border-[#48484E] rounded-[10px] p-5 sm:p-6 space-y-3.5">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#2DC275]" />
                    <h2 className="text-[16px] font-bold text-white">Phương thức thanh toán</h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('qr-demo')}
                      className={`text-left p-3.5 rounded-[8px] border transition flex items-start gap-3 cursor-pointer ${
                        paymentMethod === 'qr-demo'
                          ? 'bg-[#2DC275]/15 border-[#2DC275]'
                          : 'bg-[#424247] border-[#48484E] hover:bg-[#45454A]'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-[8px] flex items-center justify-center shrink-0 ${
                          paymentMethod === 'qr-demo'
                            ? 'bg-[#2DC275] text-[#18181B]'
                            : 'bg-[#27272A] text-[#B8B8C0]'
                        }`}
                      >
                        <QrCode className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold text-white">
                          Chuyển khoản QR (Demo)
                        </div>
                        <div className="text-xs text-[#B8B8C0] mt-0.5">
                          Hiển thị mã QR mô phỏng xác nhận đơn
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('ewallet-demo')}
                      className={`text-left p-3.5 rounded-[8px] border transition flex items-start gap-3 cursor-pointer ${
                        paymentMethod === 'ewallet-demo'
                          ? 'bg-[#2DC275]/15 border-[#2DC275]'
                          : 'bg-[#424247] border-[#48484E] hover:bg-[#45454A]'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-[8px] flex items-center justify-center shrink-0 ${
                          paymentMethod === 'ewallet-demo'
                            ? 'bg-[#2DC275] text-[#18181B]'
                            : 'bg-[#27272A] text-[#B8B8C0]'
                        }`}
                      >
                        <Wallet className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold text-white">
                          Ví điện tử (Demo)
                        </div>
                        <div className="text-xs text-[#B8B8C0] mt-0.5">
                          Mô phỏng thanh toán qua ví điện tử
                        </div>
                      </div>
                    </button>
                  </div>

                  {/* Honest Demo Notice */}
                  <div className="flex items-start gap-2.5 rounded-[8px] p-3.5 bg-[#27272A] border border-[#48484E] text-xs leading-relaxed text-[#B8B8C0]">
                    <Info className="w-4 h-4 text-[#2DC275] shrink-0 mt-0.5" />
                    <span>
                      <strong className="font-semibold text-white">Lưu ý chế độ Demo:</strong>{' '}
                      Hệ thống mô phỏng toàn bộ quy trình đặt vé, giữ ghế và phát hành vé QR mẫu.
                      Không phát sinh giao dịch trừ tiền thật.
                    </span>
                  </div>
                </section>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="tb-btn-primary h-12 w-full sm:w-auto px-7 rounded-[8px] text-[15px] font-bold text-[#18181B] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Tiếp tục thanh toán</span>
                  </button>
                </div>
              </form>
            ) : (
              /* STEP 2: QR PAYMENT SCREEN */
              <section className="bg-[#38383D] border border-[#48484E] rounded-[10px] p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#4B4B50]">
                  <div>
                    <h1 className="text-[20px] sm:text-[22px] font-bold text-white">
                      Thanh toán đơn đặt vé (Demo)
                    </h1>
                    <p className="text-[13px] text-[#B8B8C0] mt-1">
                      Phương thức:{' '}
                      <strong className="text-white">
                        {checkoutCustomer?.paymentMethod === 'ewallet-demo'
                          ? 'Ví điện tử (Demo)'
                          : 'Chuyển khoản QR (Demo)'}
                      </strong>
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] bg-[#FFB547]/15 border border-[#FFB547]/45 text-[#FFB547] text-xs font-semibold">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Đang chờ xác nhận (Demo)</span>
                  </span>
                </div>

                {/* QR + Reference Details */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center bg-[#27272A] border border-[#48484E] rounded-[10px] p-4 sm:p-5">
                  <div className="sm:col-span-5 flex flex-col items-center">
                    <div className="bg-white p-3 rounded-[8px] inline-flex items-center justify-center">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt={`Mã QR thanh toán mẫu ${demoReferenceCode}`}
                          className="w-44 h-44"
                        />
                      ) : (
                        <div className="w-44 h-44 flex items-center justify-center text-xs text-[#18181B]">
                          Đang tạo mã QR...
                        </div>
                      )}
                    </div>
                    <span className="text-[11.5px] text-[#B8B8C0] mt-2 text-center">
                      Mã QR mô phỏng (Demo) — Không quét chuyển tiền thật
                    </span>
                  </div>

                  <div className="sm:col-span-7 space-y-3 text-[13.5px]">
                    <div>
                      <div className="text-xs text-[#B8B8C0]">Số tiền cần thanh toán (Demo)</div>
                      <div className="text-[26px] font-bold text-[#2DC275] tabular-nums leading-tight mt-0.5">
                        {formatVnd(pricing.finalTotal)}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[#4B4B50]">
                      <div className="text-xs text-[#B8B8C0] mb-1">Mã tham chiếu đơn (Demo)</div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 px-3 py-2 rounded-[6px] bg-[#38383D] border border-[#48484E] font-mono text-xs font-bold text-white break-all">
                          {demoReferenceCode}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopyRef()}
                          className="h-9 px-3 rounded-[6px] tb-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          {copiedRef ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#2DC275]" />
                              <span className="text-[#2DC275]">Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Sao chép</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {holdExpiresAt !== null && (
                      <div className="flex items-center justify-between pt-2.5 border-t border-[#4B4B50] text-xs">
                        <span className="text-[#B8B8C0]">Thời gian giữ ghế còn lại</span>
                        <span
                          className={`font-mono font-bold text-[14px] tabular-nums ${
                            isHoldUrgent ? 'text-[#FF5757]' : 'text-[#FFB547]'
                          }`}
                        >
                          {formatCountdown(remainingMs)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Honest Demo Transfer Instructions (Zero fabricated bank/merchant numbers) */}
                <div className="rounded-[8px] bg-[#27272A] border border-[#48484E] p-4 space-y-2 text-[13px] text-[#B8B8C0]">
                  <div className="flex items-center gap-2 font-semibold text-white">
                    <ShieldCheck className="w-4 h-4 text-[#2DC275] shrink-0" />
                    <span>Hướng dẫn xác nhận đặt vé (Chế độ Demo)</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                    <li>
                      Kiểm tra lại danh sách ghế, thông tin người nhận vé và tổng tiền ở cột Tóm
                      tắt đơn hàng.
                    </li>
                    <li>
                      Mã QR phía trên chỉ dùng để minh họa giao diện thanh toán; hệ thống không
                      liên kết tài khoản ngân hàng thực tế và không thu tiền.
                    </li>
                    <li>
                      Nhấn nút{' '}
                      <strong className="text-white">“Xác nhận hoàn tất đặt vé (Demo)”</strong> để
                      hoàn tất giữ ghế và nhận mã vé QR điện tử.
                    </li>
                  </ol>
                </div>

                {/* Customer Info Summary */}
                {checkoutCustomer && (
                  <div className="rounded-[8px] bg-[#27272A] border border-[#48484E] p-4 text-[13px] space-y-1.5">
                    <div className="text-xs font-semibold text-[#B8B8C0] uppercase tracking-wider mb-1">
                      Thông tin người nhận vé
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#B8B8C0]">Họ và tên</span>
                      <span className="font-semibold text-white text-right">
                        {checkoutCustomer.name}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#B8B8C0]">Số điện thoại</span>
                      <span className="font-semibold text-white tabular-nums">
                        {checkoutCustomer.phone}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#B8B8C0]">Email</span>
                      <span className="font-semibold text-white text-right break-all">
                        {checkoutCustomer.email}
                      </span>
                    </div>
                  </div>
                )}

                {submitError && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-[8px] p-3.5 bg-[#FF5757]/15 border border-[#FF5757]/45 text-[13px] text-[#FF5757] font-medium"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => navigateTo(ROUTES.checkoutInfo())}
                    className="h-12 px-5 rounded-[8px] tb-btn-secondary text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Quay lại chỉnh thông tin</span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting || cartSeatIds.length === 0}
                    onClick={() => void handleCompleteDemoOrder()}
                    className="tb-btn-primary h-12 flex-1 px-6 rounded-[8px] text-[15px] font-bold text-[#18181B] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span>
                      {submitting
                        ? 'Đang phát hành vé điện tử...'
                        : 'Xác nhận hoàn tất đặt vé (Demo)'}
                    </span>
                  </button>
                </div>
              </section>
            )}
          </div>

          {/* Right Column: Sticky Order Summary */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24">
            <div className="bg-[#38383D] border border-[#48484E] rounded-[10px] overflow-hidden">
              <div className="aspect-[16/9] w-full bg-[#18181B] overflow-hidden">
                <img
                  src={assetUrl(activeShow.posterImage)}
                  alt={activeShow.title}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="p-5 space-y-4">
                <div className="space-y-1.5">
                  <h2 className="text-[17px] font-bold text-white leading-snug">
                    {activeShow.title}
                  </h2>
                  <p className="text-[13px] font-medium text-[#2DC275]">
                    {activeShow.dateLabel} • {activeShow.timeLabel}
                  </p>
                  <p className="text-[12.5px] text-[#B8B8C0] leading-relaxed">{activeShow.venue}</p>
                </div>

                <div className="pt-3.5 border-t border-[#4B4B50] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-semibold text-white tabular-nums">
                      Ghế đã chọn ({cartSeatIds.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => navigateTo(ROUTES.seatSelection(activeShow.slug))}
                      className="text-xs font-semibold text-[#2DC275] hover:underline cursor-pointer"
                    >
                      Chỉnh sửa ghế
                    </button>
                  </div>

                  <div className="divide-y divide-[#4B4B50] max-h-[240px] overflow-y-auto pr-1">
                    {cartSeatIds.map((id) => {
                      const seat = SEATS_BY_ID[id];
                      if (!seat) return null;
                      const td = TIER_DESIGN_2D[seat.tier];
                      return (
                        <div
                          key={id}
                          className="py-2 flex items-center justify-between gap-2 text-[13px]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="px-2 py-0.5 rounded-[6px] text-[11px] font-bold shrink-0"
                              style={{
                                backgroundColor: td.fill,
                                color: td.textOnFill,
                              }}
                            >
                              {td.shortLabel}
                            </span>
                            <span className="font-bold text-white shrink-0">{seat.id}</span>
                            <span className="text-xs text-[#B8B8C0] truncate">
                              Khu {seat.zoneLabel}
                            </span>
                          </div>
                          <span className="font-semibold text-white tabular-nums shrink-0">
                            {formatVnd(activeShow.tierPrices[seat.tier])}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3.5 border-t border-[#4B4B50] space-y-2 text-[13.5px]">
                  <div className="flex justify-between text-[#B8B8C0]">
                    <span className="tabular-nums">Tạm tính ({cartSeatIds.length} ghế)</span>
                    <span className="font-semibold text-white tabular-nums">
                      {formatVnd(pricing.subtotal)}
                    </span>
                  </div>

                  {pricing.discount > 0 && (
                    <div className="flex justify-between text-[#2DC275] font-medium">
                      <span>Ưu đãi ({appliedVoucher})</span>
                      <span className="tabular-nums">-{formatVnd(pricing.discount)}</span>
                    </div>
                  )}

                  <div className="text-xs text-[#B8B8C0]">
                    Giá vé đã bao gồm 01 đồ uống tại Mơ Màng Coffee &amp; Show.
                  </div>

                  <div className="pt-3 border-t border-[#4B4B50] flex items-baseline justify-between">
                    <span className="text-[15px] font-bold text-white">Tổng thanh toán</span>
                    <span className="text-[22px] font-bold text-[#2DC275] tabular-nums">
                      {formatVnd(pricing.finalTotal)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
