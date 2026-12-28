/** @type {import('tailwindcss').Config} */

// Design tokens. Colours, radii and the responsive sizes are CSS variables in src/index.css (colours
// hold space-separated RGB channels, so utilities such as bg-primary/10 work); this file gives them
// their Tailwind names.
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        // Heebo is loaded from Google Fonts in public/index.html; the rest is the fallback chain.
        // Its digits all have the same width, so columns of amounts line up.
        sans: ["Heebo", "system-ui", "-apple-system", "'Segoe UI'", "Arial", "sans-serif"],
      },
      fontSize: {
        // text-base (16/24) is the body size and text-sm (14/20) the secondary one. text-xs is the
        // label size: 13px, because Hebrew is hard to read below that.
        xs: ["0.8125rem", "1.125rem"],
        section: ["1rem", { lineHeight: "1.5rem", fontWeight: "600" }],
        title: ["1.375rem", { lineHeight: "1.75rem", fontWeight: "700" }],
        hero: ["var(--text-hero)", { lineHeight: "var(--leading-hero)", fontWeight: "700" }],
      },
      spacing: {
        card: "var(--space-card)", // 16px, 24px from sm
        section: "var(--space-section)", // 24px, 32px from sm
        touch: "2.75rem", // 44px: the smallest touch target on phones
        bar: "4rem", // the bottom bar on phones
        "above-bar": "5rem", // what has to stay clear of it: the bar and a gap
      },
      colors: {
        // Names the ui/ components and tests already rely on (shadcn-style).
        primary: {
          DEFAULT: token("primary"),
          hover: token("primary-hover"),
          soft: token("primary-soft"),
          foreground: token("primary-foreground"),
        },
        input: token("input"),
        background: token("background"),

        canvas: token("canvas"), // the page behind the cards
        card: token("card"),
        "card-foreground": token("card-foreground"),
        foreground: token("foreground"),
        border: token("border"), // hairlines: border-border, bg-border (dividers)
        muted: {
          DEFAULT: token("muted"),
          foreground: token("muted-foreground"),
        },
        income: token("income"),
        expense: token("expense"),
        danger: {
          DEFAULT: token("danger"),
          soft: token("danger-soft"),
          foreground: token("primary-foreground"),
        },
        warning: { DEFAULT: token("warning"), soft: token("warning-soft") },
        "de-emphasis": token("de-emphasis"),
        ring: token("ring"),
      },
      borderColor: {
        DEFAULT: token("border"), // the colour of a plain `border` class
      },
      ringOffsetColor: {
        DEFAULT: "rgb(var(--card))", // the gap between a field and its focus ring; white unless told otherwise
      },
      borderRadius: {
        control: "var(--radius-control)", // inputs and buttons
        card: "var(--radius-card)",
        dialog: "var(--radius-dialog)",
      },
    },
  },
  plugins: [],
}
