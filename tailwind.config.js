/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F7F7F4',
        surface: '#FFFFFF',
        'surface-muted': '#F2F4F0',
        'map-canvas': '#F4F5F1',
        'border-subtle': '#E5E8E5',
        'border-control': '#D2D8D3',
        pine: {
          DEFAULT: '#153D33',
          hover: '#0D2E26',
          light: '#E9F1ED',
          soft: '#F3F7F5',
        },
        gold: {
          DEFAULT: '#B58A4A',
          ink: '#876128',
          soft: '#F8F3EA',
        },
        ink: {
          DEFAULT: '#171B19',
          secondary: '#5B6661',
          muted: '#87918C',
        },
        brand: {
          DEFAULT: '#153D33',
          soft: '#E9F1ED',
          mist: '#F4F7F5',
          border: '#153D33',
        },
        tier: {
          vvip: '#C39A52',
          vip: '#37826C',
          standard: '#6486B5',
          economy: '#A18DBC',
        },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Be Vietnam Pro"', 'Inter', 'system-ui', 'sans-serif'],
        script: ['"Dancing Script"', '"Playfair Display"', 'cursive'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(21, 61, 51, 0.04), 0 6px 24px rgba(23, 27, 25, 0.04)',
        popover: '0 12px 36px rgba(23, 27, 25, 0.10), 0 2px 8px rgba(23, 27, 25, 0.05)',
        hud: '0 8px 28px rgba(23, 27, 25, 0.10)',
        sheet: '0 -12px 36px rgba(23, 27, 25, 0.12)',
      },
    },
  },
  plugins: [],
};
