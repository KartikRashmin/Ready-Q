import animate from "tailwindcss-animate";

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: [
    "./index.html",
    "./src/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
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
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        // Panelo UI design tokens (added to src/styles.css by the Panelo install)
        success: {
          DEFAULT: "var(--success)",
          solid: "var(--success-solid)",
          foreground: "var(--success-foreground)",
        },
        warning: {
          DEFAULT: "var(--warning)",
          solid: "var(--warning-solid)",
          foreground: "var(--warning-foreground)",
        },
        info: {
          DEFAULT: "var(--info)",
          solid: "var(--info-solid)",
          foreground: "var(--info-foreground)",
        },
        tone: {
          violet: { bg: "var(--tone-violet-bg)", border: "var(--tone-violet-border)", fg: "var(--tone-violet-fg)", solid: "var(--tone-violet-solid)" },
          green: { bg: "var(--tone-green-bg)", border: "var(--tone-green-border)", fg: "var(--tone-green-fg)", solid: "var(--tone-green-solid)" },
          blue: { bg: "var(--tone-blue-bg)", border: "var(--tone-blue-border)", fg: "var(--tone-blue-fg)", solid: "var(--tone-blue-solid)" },
          cyan: { bg: "var(--tone-cyan-bg)", border: "var(--tone-cyan-border)", fg: "var(--tone-cyan-fg)", solid: "var(--tone-cyan-solid)" },
          orange: { bg: "var(--tone-orange-bg)", border: "var(--tone-orange-border)", fg: "var(--tone-orange-fg)", solid: "var(--tone-orange-solid)" },
          yellow: { bg: "var(--tone-yellow-bg)", border: "var(--tone-yellow-border)", fg: "var(--tone-yellow-fg)", solid: "var(--tone-yellow-solid)" },
        },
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
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [animate],
};
