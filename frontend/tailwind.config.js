/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Clean, crisp high-contrast carbon slate surfaces
        navy: {
          950: '#090C10',
          900: '#10151C',
          850: '#161D27',
          800: '#1E2836',
          700: '#2D3B4F',
          600: '#41546F',
        },
        // Classic crisp high-contrast stadium emerald
        pitch: {
          300: '#86EFAC',
          400: '#4ADE80',
          500: '#22C55E',
          600: '#16A34A',
          700: '#15803D',
        },
        // Crisp broadcast secondary accents
        brand: {
          blue: '#38BDF8',
          purple: '#818CF8',
        },
        // Maximum readability neutral slate text ramp
        slate: {
          100: '#F8FAFC',
          200: '#E2E8F0',
          300: '#CBD5E1',
          400: '#A8B7CC',
          500: '#879AB5',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      animation: {
        'pulse-live': 'pulseLive 1.8s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'slide-in': 'slideIn 0.25s ease-out',
      },
      keyframes: {
        pulseLive: {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.45', transform: 'scale(1.15)' },
        },
        slideIn: {
          '0%': { opacity: '0', transform: 'translateY(-6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      boxShadow: {
        neon: '0 0 22px -6px rgba(34, 197, 94, 0.45)',
        'neon-blue': '0 0 22px -6px rgba(56, 189, 248, 0.4)',
        'neon-purple': '0 0 22px -6px rgba(129, 140, 248, 0.4)',
      },
    },
  },
  plugins: [],
};
