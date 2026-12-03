/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#15233F', 900: '#0E182D', 800: '#15233F', 700: '#1E3157', 600: '#2A4170' },
        cobalt: { DEFAULT: '#1D4ED8', 50: '#EEF3FF', 100: '#DCE6FE', 300: '#8FB0F7', 400: '#5B86F0', 500: '#2F5FE3', 600: '#1D4ED8', 700: '#1A41B0' },
        present: '#1F9D6B', half: '#E0A526', paid: '#6D5EF0', absent: '#E1574C', holiday: '#4FB3D9', weekoff: '#8B93A1', unpaid: '#B4532A',
        bg: v('bg'), surface: v('surface'), 'surface-2': v('surface-2'), ink: v('ink'), muted: v('muted'), line: v('line'),
      },
      fontFamily: {
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: { xl: '14px', '2xl': '18px', '3xl': '24px' },
      boxShadow: {
        card: '0 1px 2px rgb(16 24 40 / 0.04), 0 1px 1px rgb(16 24 40 / 0.03)',
        lift: '0 12px 32px -12px rgb(21 35 63 / 0.25)',
        hero: '0 24px 60px -24px rgb(21 35 63 / 0.55)',
      },
      screens: { xs: '400px' },
    },
  },
  plugins: [],
};
