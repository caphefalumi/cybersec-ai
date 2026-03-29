/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  // Tailwind v4 primarily uses CSS @theme directive
  // This config provides fallback and extends behavior
  theme: {
    extend: {},
  },
  plugins: [],
}
