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
        sans: ["var(--font-inter)", "-apple-system", "BlinkMacSystemFont", "SF Pro Text", "sans-serif"],
      },
      colors: {
        canvas: "#FFFFFF",
        alabaster: "#F5F5F7",
        obsidian: "#111111",
        slate: "#6E6E73",
        muted: "#86868B",
        hairline: "#E5E5E7",
      },
    },
  },
  plugins: [],
};

export default config;
