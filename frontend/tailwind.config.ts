import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ["var(--font-display)", "Plus Jakarta Sans", "Inter", "sans-serif"],
        sans: ["var(--font-body)", "Inter", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
      },
      colors: {
        sun: "#FFCC29",
        cream: "#FFF8EB",
        ink: "#18132B",
        royal: "#2B50EC",
        coral: "#FF5A36",
        emerald: {
          DEFAULT: "#10B981",
          50: "#ECFDF5",
          100: "#D1FAE5",
          500: "#10B981",
          600: "#059669",
          700: "#047857",
        },
        hotpink: "#EC4899",
      },
      boxShadow: {
        "brut-lg": "6px 6px 0px #18132B",
        brut: "4px 4px 0px #18132B",
        "brut-sm": "2px 2px 0px #18132B",
        "brut-hover": "2px 2px 0px #18132B",
      },
    },
  },
  plugins: [],
};

export default config;
