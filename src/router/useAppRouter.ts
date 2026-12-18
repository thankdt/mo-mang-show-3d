import { useEffect, useState } from 'react';
import type { CheckoutStep, ScreenId } from '@/types/venue';

export interface AppRoute {
  screen: ScreenId;
  showSlug?: string;
  checkoutStep?: CheckoutStep;
  orderCode?: string;
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function normalizeHashTarget(hashOrPath: string): string {
  const trimmed = hashOrPath.trim();
  if (!trimmed || trimmed === '#' || trimmed === '/') return '#/';
  if (trimmed.startsWith('#/')) return trimmed;
  if (trimmed.startsWith('#')) return `#/${trimmed.slice(1).replace(/^\/+/, '')}`;
  if (trimmed.startsWith('/')) return `#${trimmed}`;
  return `#/${trimmed}`;
}

export function parseHashRoute(rawHash: string): AppRoute {
  const withoutHash = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  const pathOnly = withoutHash.split('?')[0] ?? '';
  const normalized = pathOnly.replace(/\/+$/, '') || '/';
  const segments = normalized.split('/').filter(Boolean);

  if (segments.length === 0) {
    return { screen: 'home' };
  }

  const [first, second] = segments;

  if (first === 'events' && second) {
    return { screen: 'event-detail', showSlug: safeDecode(second) };
  }

  if (first === 'booking' && second) {
    return { screen: 'seat-selection', showSlug: safeDecode(second) };
  }

  if (first === 'checkout') {
    if (second === 'payment') {
      return { screen: 'checkout', checkoutStep: 'payment' };
    }
    if (!second) {
      return { screen: 'checkout', checkoutStep: 'info' };
    }
  }

  if (first === 'confirmation' && second) {
    return { screen: 'confirmation', orderCode: safeDecode(second) };
  }

  if (first === 'my-tickets' && segments.length === 1) {
    return { screen: 'my-tickets' };
  }

  return { screen: 'home' };
}

export function buildHashRoute(route: AppRoute): string {
  switch (route.screen) {
    case 'home':
      return '#/';
    case 'event-detail':
      return route.showSlug ? `#/events/${encodeURIComponent(route.showSlug)}` : '#/';
    case 'seat-selection':
      return route.showSlug ? `#/booking/${encodeURIComponent(route.showSlug)}` : '#/';
    case 'checkout':
      return route.checkoutStep === 'payment' ? '#/checkout/payment' : '#/checkout';
    case 'confirmation':
      return route.orderCode ? `#/confirmation/${encodeURIComponent(route.orderCode)}` : '#/my-tickets';
    case 'my-tickets':
      return '#/my-tickets';
    default:
      return '#/';
  }
}

export const ROUTES = {
  home: () => '#/',
  eventDetail: (slug: string) => `#/events/${encodeURIComponent(slug)}`,
  seatSelection: (slug: string) => `#/booking/${encodeURIComponent(slug)}`,
  checkoutInfo: () => '#/checkout',
  checkoutPayment: () => '#/checkout/payment',
  confirmation: (orderCode: string) => `#/confirmation/${encodeURIComponent(orderCode)}`,
  myTickets: () => '#/my-tickets',
} as const;

export function navigateTo(hashOrPath: string): void {
  if (typeof window === 'undefined') return;
  const target = normalizeHashTarget(hashOrPath);
  if (window.location.hash !== target) {
    window.location.hash = target;
  }
}

export function replaceRoute(hashOrPath: string): void {
  if (typeof window === 'undefined') return;
  const target = normalizeHashTarget(hashOrPath);
  if (window.location.hash === target) return;
  const base = `${window.location.pathname}${window.location.search}`;
  window.location.replace(`${base}${target}`);
}

export function goBack(fallbackHash = '#/'): void {
  if (typeof window === 'undefined') return;
  if (window.history.length > 1) {
    window.history.back();
  } else {
    navigateTo(fallbackHash);
  }
}

function readCurrentHash(): string {
  if (typeof window === 'undefined') return '#/';
  return window.location.hash || '#/';
}

export function useAppRouter() {
  const [currentHash, setCurrentHash] = useState<string>(readCurrentHash);

  useEffect(() => {
    const sync = () => {
      setCurrentHash(readCurrentHash());
    };
    window.addEventListener('hashchange', sync);
    sync();
    return () => {
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  const route = parseHashRoute(currentHash);

  return {
    route,
    currentHash,
    navigateTo,
    replaceRoute,
    goBack,
  };
}
