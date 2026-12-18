/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F5F6F8',
        surface: '#FFFFFF',
        'surface-muted': '#F8FAFC',
        'map-canvas': '#F2F4F7',
        'border-subtle': '#E2E8F0',
        'border-control': '#CBD5E1',
        ink: {
          DEFAULT: '#0F172A',
          secondary: '#475569',
          muted: '#64748B',
        },
        brand: {
          DEFAULT: '#B45309',
          soft: '#FEF3C7',
          mist: '#FFFBEB',
          border: '#F59E0B',
        },
        tier: {
          vvip: '#C0267D',
          vip: '#DC2626',
          standard: '#2563EB',
          economy: '#B45309',
        },
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Be Vietnam Pro"', 'Inter', 'system-ui', 'sans-serif'],
        script: ['"Dancing Script"', '"Cormorant Garamond"', 'cursive'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(15, 23, 42, 0.06), 0 4px 16px rgba(15, 23, 42, 0.04)',
        hud: '0 8px 28px rgba(15, 23, 42, 0.12)',
        sheet: '0 -12px 36px rgba(15, 23, 42, 0.14)',
      },
    },
  },
  plugins: [],
};
