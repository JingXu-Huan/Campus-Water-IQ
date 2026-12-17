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
          50: '#eef4fd',
          100: '#dce9fb',
          200: '#bfd6f7',
          300: '#93b8f2',
          400: '#5b8fe0',
          500: '#2568d4',
          600: '#1d56b8',
          700: '#174699',
          800: '#12377a',
          900: '#0f1e33',
        },
        bento: {
          canvas: '#f5f7fa',
          border: '#e5e9f0',
          blue: '#2568d4',
          navy: '#0f1e33',
        },
      },
      boxShadow: {
        'card': '0 1px 2px rgba(15, 23, 42, 0.04)',
        'card-hover': '0 6px 20px rgba(37, 104, 212, 0.07)',
      },
    },
  },
  plugins: [],
}
