import { Component, type ErrorInfo, type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { isChunkLoadError, triggerSafeChunkReload } from '@/utils/chunkRecovery';
import { App } from './App';
import './index.css';

class RootErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; isChunkError: boolean }
> {
  state = { hasError: false, isChunkError: false };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, isChunkError: isChunkLoadError(error) };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    if (isChunkLoadError(error)) {
      triggerSafeChunkReload();
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            background: '#070B12',
            color: '#FFFBF8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: '420px',
              width: '100%',
              background: '#0F172A',
              border: '1px solid rgba(232,185,81,0.45)',
              borderRadius: '20px',
              padding: '24px',
              textAlign: 'center',
            }}
          >
            <h2 style={{ fontSize: '17px', fontWeight: 700, color: '#F9DE91', margin: '0 0 8px' }}>
              {this.state.isChunkError
                ? 'Hệ thống vừa có bản cập nhật mới'
                : 'Trang vừa gặp sự cố tạm thời'}
            </h2>
            <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.78)', lineHeight: 1.5, margin: '0 0 18px' }}>
              Các ghế bạn đang giữ chỗ vẫn được bảo toàn an toàn trên máy chủ. Bấm nút bên dưới để tải lại phiên bản mới nhất và tiếp tục thanh toán.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                width: '100%',
                padding: '12px 16px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #E8B951, #F9DE91)',
                color: '#141008',
                fontWeight: 700,
                fontSize: '14px',
                cursor: 'pointer',
              }}
            >
              Tải lại trang &amp; giữ nguyên ghế đang chọn
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    triggerSafeChunkReload();
  });

  // Eagerly kick off 3D engine chunk download on Desktop ONLY when landing directly on a show URL
  // (keeps Editorial Homepage `/`, Schedule `/lich-dien`, Mobile < 1024px & #admin zero-overhead!).
  const cleanPath = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';
  const isAdminUrl = cleanPath === '/admin' || window.location.hash === '#admin';
  const isEditorialUrl =
    cleanPath === '/' ||
    cleanPath === '/lich-dien' ||
    cleanPath === '/trang-chu-moi' ||
    cleanPath === '/lich-dien-moi' ||
    cleanPath === '/sale' ||
    cleanPath === '/ctv' ||
    cleanPath === '/theq';
  const hasDirectShowQuery = /[?&](show|showId)=/i.test(window.location.search);
  if (!isAdminUrl && (!isEditorialUrl || hasDirectShowQuery) && window.innerWidth >= 1024) {
    void import('@/scene/MoMangCanvas').catch(() => undefined);
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </StrictMode>
);
