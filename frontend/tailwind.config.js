/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          '"Segoe UI"',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono"',
          '"SFMono-Regular"',
          '"Cascadia Mono"',
          'ui-monospace',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        primary: {
          50: '#eef5f9',
          100: '#dcebf3',
          200: '#b8d7e7',
          300: '#89bdd6',
          400: '#5599ba',
          500: '#2a6f8e',
          600: '#235e79',
          700: '#1b4a60',
          800: '#163b4d',
          900: '#111827',
        },
        water: {
          light: '#eef5f9',
          DEFAULT: '#2a6f8e',
          dark: '#1b4a60',
        },
      },
      boxShadow: {
        'card': '0 1px 2px rgba(17, 24, 39, 0.04)',
        'card-hover': '0 4px 12px rgba(17, 24, 39, 0.06)',
      },
    },
  },
  plugins: [],
}
