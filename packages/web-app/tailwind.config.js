/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    screens: {
      xs: "360px",
      sm: "640px",
      md: "768px",
      lg: "1024px",
    },
    extend: {
      spacing: {
        touch: "44px",
        "touch-lg": "48px",
        header: "56px",
        nav: "64px",
      },
      colors: {
        brand: {
          DEFAULT: "#d32f2f",
          dark: "#9a0007",
          light: "#ff6659",
        },
        fame: "var(--color-fame)",
        ring: {
          canvas: "#c4a574",
          ropes: "#1a1a2e",
          floor: "#8b6914",
        },
        vitals: {
          hp: "#2e7d32",
          energy: "#1565c0",
          eq: "#ef6c00",
        },
      },
      fontFamily: {
        display: ['"Oswald"', "Impact", "sans-serif"],
        body: ['"Source Sans 3"', "system-ui", "sans-serif"],
        fame: ['"Cormorant Garamond"', "Georgia", "serif"],
      },
      minHeight: {
        touch: "44px",
        "touch-lg": "48px",
      },
      minWidth: {
        touch: "44px",
        "touch-lg": "48px",
      },
    },
  },
  plugins: [],
};
