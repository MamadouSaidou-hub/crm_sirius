import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        sirius: {
          // Theme-dependent surfaces (driven by CSS variables, light + dark)
          navy: "hsl(var(--sirius-navy) / <alpha-value>)",
          ink: "hsl(var(--sirius-ink) / <alpha-value>)",
          muted: "hsl(var(--sirius-muted) / <alpha-value>)",
          subtext: "hsl(var(--sirius-subtext) / <alpha-value>)",
          // Brand & semantic accents (constant across themes)
          gold: "#EAC14B",
          teal: "#1FB8E0",
          border: "#2A3142",
          text: "#E5E7EB",
          danger: "#EF4444",
          success: "#22C55E",
          warning: "#F59E0B",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        heading: ["var(--font-poppins)", "var(--font-inter)", "sans-serif"],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "ocr-highlight": {
          "0%": { boxShadow: "0 0 0 3px rgba(234, 193, 75, 0.0)", backgroundColor: "rgba(234, 193, 75, 0.0)" },
          "15%": { boxShadow: "0 0 0 3px rgba(234, 193, 75, 0.45)", backgroundColor: "rgba(234, 193, 75, 0.15)" },
          "100%": { boxShadow: "0 0 0 3px rgba(234, 193, 75, 0.0)", backgroundColor: "rgba(234, 193, 75, 0.0)" },
        },
        "ocr-highlight-warn": {
          "0%": { boxShadow: "0 0 0 3px rgba(245, 158, 11, 0.0)", backgroundColor: "rgba(245, 158, 11, 0.0)" },
          "15%": { boxShadow: "0 0 0 3px rgba(245, 158, 11, 0.5)", backgroundColor: "rgba(245, 158, 11, 0.18)" },
          "100%": { boxShadow: "0 0 0 3px rgba(245, 158, 11, 0.0)", backgroundColor: "rgba(245, 158, 11, 0.0)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.2s ease-out",
        "slide-up": "slide-up 0.25s ease-out",
        "ocr-highlight": "ocr-highlight 2.4s ease-out",
        "ocr-highlight-warn": "ocr-highlight-warn 2.4s ease-out",
      },
    },
  },
  plugins: [tailwindcssAnimate],
};

export default config;
