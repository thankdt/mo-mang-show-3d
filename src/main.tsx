import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

// Eagerly kick off 3D engine chunk download on Desktop Storefront in parallel with React mount
// (eliminates serial waterfall while keeping Mobile < 1024px and #admin zero-overhead!).
if (typeof window !== 'undefined') {
  const isAdminUrl = window.location.pathname === '/admin' || window.location.hash === '#admin';
  if (!isAdminUrl && window.innerWidth >= 1024) {
    void import('@/scene/MoMangCanvas');
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
