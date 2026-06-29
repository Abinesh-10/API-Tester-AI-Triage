/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // Cold clinical gray-blue console palette. Deliberately not Tailwind's
      // slate/zinc defaults; chosen for a forensic security-tool feel.
      colors: {
        base: "#1A1D21",
        surface: "#212529",
        "surface-2": "#282D33",
        line: "#363C44",
        "line-soft": "#2E343B",
        ink: "#E4E7EA",
        "ink-dim": "#9AA2AA",
        "ink-faint": "#69727B",
        // Severity-coded accent system.
        critical: "#B5362C",
        high: "#BD6233",
        medium: "#BE9430",
        low: "#90814A",
        info: "#3C8A80",
        teal: "#3C8A80",
      },
      fontFamily: {
        // Slab/serif display for evidence-log feel; technical mono for data.
        serif: ['"Source Serif 4"', "Georgia", "serif"],
        mono: ['"Red Hat Mono"', "Consolas", "monospace"],
      },
      // Register explicit weights so font-weight utilities resolve to faces we
      // actually load (avoids the font-700/font-600 footgun).
      fontWeight: {
        normal: "400",
        medium: "500",
        semibold: "600",
        bold: "700",
      },
      borderRadius: {
        // Sharp/square corners. Nothing rounded-2xl/3xl here.
        none: "0",
        sm: "1px",
        DEFAULT: "2px",
      },
    },
  },
  plugins: [],
};
