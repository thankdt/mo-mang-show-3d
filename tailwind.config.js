/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#070B10',
        panel: '#101820',
        'panel-deep': '#0B1118',
        gold: '#E8B951',
        'gold-light': '#F9DE91',
        'gold-dark': '#B88424',
        ivory: '#F5F5F5',
        muted: '#A1A8B3',
        tier: {
          vvip: '#EC008C',
          vip: '#E72D35',
          standard: '#244DFF',
          economy: '#FFA51F',
        },
      },
      fontFamily: {
        display: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"SF Pro Text"', '"Inter"', 'system-ui', 'sans-serif'],
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"SF Pro Display"', '"Inter"', 'system-ui', 'sans-serif'],
        mono: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"SF Pro Display"', '"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        gold: '0 0 24px rgba(232, 185, 81, 0.25)',
        'gold-strong': '0 4px 28px rgba(232, 185, 81, 0.45)',
        glass: '0 8px 32px rgba(0, 0, 0, 0.55)',
      },
    },
  },
  plugins: [],
};
