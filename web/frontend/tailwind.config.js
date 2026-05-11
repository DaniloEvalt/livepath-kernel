/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef7ff",
          100: "#d9edff",
          200: "#bce0ff",
          300: "#8eccff",
          400: "#59aeff",
          500: "#338bfc",
          600: "#1d6cf1",
          700: "#1556de",
          800: "#1846b4",
          900: "#193e8d",
          950: "#142756",
        },
      },
    },
  },
  plugins: [],
};
