/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'huy' = connect directly to Huy's NestJS /api/v1 + Socket.IO; 'local' = local Express/SQLite; 'auto' = huy if VITE_API_URL is set */
  readonly VITE_API_MODE?: 'huy' | 'local' | 'auto';
  /** Base URL of Huy's NestJS REST API, e.g. http://localhost:4000/api/v1 or https://api.momangshow.vn/api/v1 */
  readonly VITE_API_URL?: string;
  /** Base URL of Huy's Socket.IO server, e.g. http://localhost:4000 or https://api.momangshow.vn */
  readonly VITE_SOCKET_URL?: string;
  /** URL of Huy's Unified Admin + POS + Check-in PWA portal, e.g. http://localhost:3001 or https://admin.momangshow.vn */
  readonly VITE_HUY_ADMIN_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
