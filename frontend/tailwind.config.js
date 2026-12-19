/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        emeraldShell: "#004E40",
        forestTeal: "#00796B",
        primaryTeal: "#009688",
        brightTeal: "#4DB6AC",
        softMint: "#B2DFDB",
        workspaceBg: "#F7FAF9",
        contentSurface: "#FFFFFF",
        secondarySurface: "#EEF4F1",
        borderLight: "#DCE7E1",
        inkPrimary: "#172923",
        inkSecondary: "#64756E",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
