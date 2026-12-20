import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface AdminModalPortalProps {
  children: React.ReactNode;
  onClose?: () => void;
  zIndexClass?: string;
}

/**
 * Renders any Admin modal, bottom-sheet, or slide-over drawer directly onto document.body
 * inside an `.admin-apple-ui` root so it is NEVER clipped by overflow, stacking contexts,
 * or overlapped by the mobile sticky header / bottom navigation bar.
 */
export function AdminModalPortal({
  children,
  onClose,
  zIndexClass = 'z-[100]',
}: AdminModalPortalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className={`admin-apple-ui !bg-transparent fixed inset-0 ${zIndexClass} pointer-events-auto`}>
      {children}
    </div>,
    document.body
  );
}
