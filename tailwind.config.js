/** @type {import('tailwindcss').Config} */
// Tailwind 3 (couleurs en rgb) : html2canvas ne sait pas lire les couleurs oklch de Tailwind 4.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        gisNavy: "#123466",
        gisNavyDark: "#0B2245",
        gisRed: "#DC141E",
        gisRedDark: "#B50E17",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Montserrat", "Inter", "sans-serif"],
      },
    },
  },
  plugins: [],
};
