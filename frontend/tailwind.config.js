/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["DM Sans", "Segoe UI", "sans-serif"],
        mono: ["JetBrains Mono", "IBM Plex Mono", "ui-monospace", "monospace"],
      },
      colors: {
        ink: "#07111f",
        panel: "#0d1b2e",
        accent: "#22d3ee",
        mint: "#34d399",
      },
    },
  },
  plugins: [],
};
