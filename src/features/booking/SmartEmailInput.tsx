import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, X } from 'lucide-react';

const GMAIL_DOMAIN = '@gmail.com';

const GMAIL_TYPO_DOMAINS = new Set([
  'gmai.com',
  'gmial.com',
  'gmal.com',
  'gamil.com',
  'gnail.com',
  'gmali.com',
  'gmaill.com',
  'gmail.con',
  'gmail.co',
  'gmail.cm',
  'gmail.om',
  'gmail.comm',
  'gmail.cmo',
  'gmail.vn',
  'gmai.vn',
  'gmail.com.vn',
]);

const OTHER_TYPO_MAP: Record<string, string> = {
  'iclod.com': 'icloud.com',
  'icoud.com': 'icloud.com',
  'icloud.con': 'icloud.com',
  'icloud.co': 'icloud.com',
  'yaho.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'yhoo.com': 'yahoo.com',
  'yahoo.com.v': 'yahoo.com.vn',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'hotmial.com': 'hotmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
};

export interface EmailTypoSuggestion {
  wrongDomain: string;
  suggestedEmail: string;
  suggestedDomain: string;
}

export function detectEmailDomainTypo(email: string): EmailTypoSuggestion | null {
  const cleaned = email.trim().toLowerCase();
  const atIdx = cleaned.indexOf('@');
  if (atIdx <= 0 || atIdx === cleaned.length - 1) return null;
  const local = cleaned.slice(0, atIdx);
  const domain = cleaned.slice(atIdx + 1);
  if (GMAIL_TYPO_DOMAINS.has(domain)) {
    return {
      wrongDomain: domain,
      suggestedDomain: 'gmail.com',
      suggestedEmail: `${local}@gmail.com`,
    };
  }
  const fixedOther = OTHER_TYPO_MAP[domain];
  if (fixedOther) {
    return {
      wrongDomain: domain,
      suggestedDomain: fixedOther,
      suggestedEmail: `${local}@${fixedOther}`,
    };
  }
  return null;
}

interface SmartEmailInputProps {
  value: string;
  onChange: (fullEmail: string) => void;
  id?: string;
  required?: boolean;
  label?: string;
  placeholderLocal?: string;
}

/**
 * Single seamless inline Email input with pinned `@gmail.com` suffix flowing right after
 * the user's typed text (zero split boxes, zero cursor jumping on iOS/Android Telex).
 * - Tap `×` at the right edge (or type `@` for another domain) to switch cleanly to free-form input.
 * - Automatically strips duplicate `@gmail.com` on paste/autofill and catches common domain typos.
 */
export function SmartEmailInput({
  value,
  onChange,
  id = 'booking-email',
  required = true,
  label,
  placeholderLocal = 'nguyenvanan',
}: SmartEmailInputProps) {
  const [gmailMode, setGmailMode] = useState(true);
  const [localInput, setLocalInput] = useState('');
  const [freeInput, setFreeInput] = useState('');
  const [scrollLeft, setScrollLeft] = useState(0);
  const [autoFixNotice, setAutoFixNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const flashNotice = (msg: string) => {
    setAutoFixNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setAutoFixNotice(null), 3500);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Sync external value resets (e.g. clearing form after checkout)
  useEffect(() => {
    if (!value) {
      setLocalInput('');
      setFreeInput('');
      setScrollLeft(0);
      return;
    }
    const lower = value.trim().toLowerCase();
    if (gmailMode) {
      const expected = localInput ? `${localInput}${GMAIL_DOMAIN}` : '';
      if (lower !== expected) {
        if (lower.endsWith(GMAIL_DOMAIN)) {
          setLocalInput(lower.slice(0, -GMAIL_DOMAIN.length));
        } else if (lower.includes('@')) {
          setGmailMode(false);
          setFreeInput(lower);
        } else {
          setLocalInput(lower);
        }
      }
    } else if (lower !== freeInput) {
      setFreeInput(lower);
    }
  }, [value, gmailMode, localInput, freeInput]);

  const syncScroll = () => {
    if (inputRef.current) {
      setScrollLeft(inputRef.current.scrollLeft);
    }
  };

  const handleGmailInputChange = (raw: string) => {
    const cleaned = raw.replace(/\s+/g, '');

    if (cleaned.includes('@')) {
      const atIdx = cleaned.indexOf('@');
      const localPart = cleaned.slice(0, atIdx).replace(/@/g, '');
      const domainPart = cleaned.slice(atIdx + 1).toLowerCase();

      // Pasted or autofilled exact `@gmail.com` -> keep seamless Gmail mode without duplicating!
      if (domainPart === 'gmail.com') {
        setLocalInput(localPart);
        onChange(localPart ? `${localPart}${GMAIL_DOMAIN}` : '');
        requestAnimationFrame(syncScroll);
        return;
      }

      // Pasted common Gmail typo (`@gmai.com`, `@gmial.com`, ...) -> auto-fix seamlessly!
      if (GMAIL_TYPO_DOMAINS.has(domainPart)) {
        setLocalInput(localPart);
        onChange(localPart ? `${localPart}${GMAIL_DOMAIN}` : '');
        flashNotice(`Đã tự chỉnh đuôi @${domainPart} thành @gmail.com`);
        requestAnimationFrame(syncScroll);
        return;
      }

      // User intentionally typed `@` or pasted a non-Gmail domain (`@icloud.com`, company email)
      setGmailMode(false);
      setFreeInput(cleaned);
      setScrollLeft(0);
      onChange(cleaned);
      return;
    }

    setLocalInput(cleaned);
    onChange(cleaned ? `${cleaned}${GMAIL_DOMAIN}` : '');
    requestAnimationFrame(syncScroll);
  };

  const handleFreeInputChange = (raw: string) => {
    const cleaned = raw.replace(/\s+/g, '');
    setFreeInput(cleaned);
    onChange(cleaned);
  };

  const handleDisableGmailMode = () => {
    const nextVal = localInput;
    setGmailMode(false);
    setFreeInput(nextVal);
    setScrollLeft(0);
    onChange(nextVal);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        const len = el.value.length;
        try {
          el.setSelectionRange(len, len);
        } catch {
          // ignore on email input types
        }
      }
    });
  };

  const handleEnableGmailMode = () => {
    const atIdx = freeInput.indexOf('@');
    const localPart = (atIdx >= 0 ? freeInput.slice(0, atIdx) : freeInput).replace(/\s+/g, '');
    setGmailMode(true);
    setLocalInput(localPart);
    setScrollLeft(0);
    onChange(localPart ? `${localPart}${GMAIL_DOMAIN}` : '');
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const typoSuggestion = !gmailMode ? detectEmailDomainTypo(freeInput) : null;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[11px] text-[#A1A8B3] block">
          {label ??
            (required
              ? gmailMode
                ? 'Email (nhận vé QR qua Gmail) *'
                : 'Email (nhận vé QR) *'
              : gmailMode
                ? 'Email nhận vé QR qua Gmail (tùy chọn)'
                : 'Email nhận vé QR (tùy chọn)')}
        </label>
        {!gmailMode && (
          <button
            type="button"
            onClick={handleEnableGmailMode}
            className="text-[10.5px] font-semibold text-[#F9DE91] hover:text-[#FFE9AA] transition cursor-pointer"
          >
            + Dùng @gmail.com
          </button>
        )}
      </div>

      {gmailMode ? (
        <div className="relative flex items-center rounded-xl bg-black/40 border border-white/15 focus-within:border-[#E8B951] transition overflow-hidden">
          <div className="relative flex-1 min-w-0 overflow-hidden">
            {/* Inline pixel-aligned `@gmail.com` mirror flowing seamlessly right after user text */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center px-3 pr-10 sm:pr-9 text-[14px] sm:text-xs font-sans font-normal leading-normal tracking-normal whitespace-pre overflow-hidden select-none"
            >
              <span
                className="inline-flex items-center will-change-transform"
                style={{ transform: `translateX(-${scrollLeft}px)` }}
              >
                {localInput ? (
                  <>
                    <span className="invisible">{localInput}</span>
                    <span className="text-[#F9DE91]/85 font-medium">{GMAIL_DOMAIN}</span>
                  </>
                ) : (
                  <>
                    <span className="text-white/35">{placeholderLocal}</span>
                    <span className="text-[#F9DE91]/70 font-medium">{GMAIL_DOMAIN}</span>
                  </>
                )}
              </span>
            </div>

            <input
              ref={inputRef}
              id={id}
              required={required}
              type="text"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={localInput}
              onChange={(e) => handleGmailInputChange(e.target.value)}
              onScroll={syncScroll}
              onKeyUp={syncScroll}
              onSelect={syncScroll}
              aria-label="Tên tài khoản Gmail (đã gắn sẵn @gmail.com)"
              className="relative z-10 w-full bg-transparent px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 pr-10 sm:pr-9 text-[14px] sm:text-xs font-sans font-normal leading-normal tracking-normal text-white caret-[#E8B951] outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleDisableGmailMode}
            title="Tắt đuôi @gmail.com để nhập đuôi email khác (iCloud, công ty...)"
            aria-label="Tắt đuôi @gmail.com để nhập đuôi email khác"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-6 sm:h-6 rounded-full flex items-center justify-center text-white/55 hover:text-white hover:bg-white/15 active:bg-white/20 transition cursor-pointer"
          >
            <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>
      ) : (
        <input
          ref={inputRef}
          id={id}
          required={required}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={freeInput}
          onChange={(e) => handleFreeInputChange(e.target.value)}
          placeholder="VD: khachhang@icloud.com hoặc email công ty"
          className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-xl bg-black/40 border border-white/15 text-[14px] sm:text-xs text-white placeholder:text-white/35 focus:border-[#E8B951] outline-none"
        />
      )}

      {autoFixNotice && (
        <div className="flex items-center gap-1.5 text-[10.5px] text-emerald-300">
          <Check className="w-3 h-3 shrink-0" />
          <span>{autoFixNotice}</span>
        </div>
      )}

      {typoSuggestion && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-500/15 border border-amber-400/40 px-2.5 py-1.5 text-[11px] text-amber-100">
          <span className="inline-flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            Có vẻ bạn gõ nhầm <strong className="font-mono text-red-200">@{typoSuggestion.wrongDomain}</strong>?
          </span>
          <button
            type="button"
            onClick={() => {
              if (typoSuggestion.suggestedDomain === 'gmail.com') {
                const local = typoSuggestion.suggestedEmail.slice(0, -GMAIL_DOMAIN.length);
                setGmailMode(true);
                setLocalInput(local);
                setScrollLeft(0);
                onChange(typoSuggestion.suggestedEmail);
              } else {
                setFreeInput(typoSuggestion.suggestedEmail);
                onChange(typoSuggestion.suggestedEmail);
              }
              flashNotice(`Đã sửa thành ${typoSuggestion.suggestedEmail}`);
            }}
            className="rounded-md bg-amber-400/25 hover:bg-amber-400/35 border border-amber-300/50 px-2 py-0.5 text-[10.5px] font-bold text-[#F9DE91] cursor-pointer"
          >
            Đổi sang {typoSuggestion.suggestedEmail}
          </button>
        </div>
      )}
    </div>
  );
}
