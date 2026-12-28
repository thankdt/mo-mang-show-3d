import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

// Eagerly kick off 3D engine chunk download on Desktop ONLY when landing directly on a show URL
// (keeps Editorial Homepage `/`, Schedule `/lich-dien`, Mobile < 1024px & #admin zero-overhead!).
if (typeof window !== 'undefined') {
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
    void import('@/scene/MoMangCanvas');
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
