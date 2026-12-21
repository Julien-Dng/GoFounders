/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        background: 'var(--background)',
        foreground: 'rgb(var(--foreground-rgb) / <alpha-value>)',
        card: {
          DEFAULT: 'var(--card)',
          foreground: 'var(--card-foreground)',
        },
        primary: {
          DEFAULT: 'rgb(var(--primary-rgb) / <alpha-value>)',
          foreground: 'rgb(var(--primary-foreground-rgb) / <alpha-value>)',
        },
        secondary: {
          DEFAULT: 'var(--secondary)',
          foreground: 'var(--secondary-foreground)',
        },
        muted: {
          DEFAULT: 'var(--muted)',
          foreground: 'var(--muted-foreground)',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent-rgb) / <alpha-value>)',
          foreground: 'var(--accent-foreground)',
        },
        destructive: {
          DEFAULT: 'color-mix(in srgb, var(--destructive) calc(<alpha-value> * 100%), transparent)',
          foreground: 'var(--destructive-foreground)',
        },
        ma: {
          DEFAULT: 'var(--ma)',
          foreground: 'var(--ma-foreground)',
        },
        success: 'color-mix(in srgb, var(--success) calc(<alpha-value> * 100%), transparent)',
        warning: 'color-mix(in srgb, var(--warning) calc(<alpha-value> * 100%), transparent)',
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
        // Ocre « prix et cession » : remplace l'orange vif d'origine dans toute l'appli (voir docs/DESIGN.md).
        amber: {
          50: '#FBF6EE', 100: '#F4E8D4', 200: '#E8D0A8', 300: '#D8B072', 400: '#C08A3E',
          500: '#9F5F12', 600: '#874F0D', 700: '#6F4109', 800: '#563208', 900: '#3F2506', 950: '#281703',
        },
        orange: {
          50: '#FBF6EE', 100: '#F4E8D4', 200: '#E8D0A8', 300: '#D8B072', 400: '#C08A3E',
          500: '#9F5F12', 600: '#874F0D', 700: '#6F4109', 800: '#563208', 900: '#3F2506', 950: '#281703',
        },
        ochre: 'var(--ochre)',
      },
      fontFamily: {
        sans: ['Inter', '"Helvetica Neue"', 'Arial', 'sans-serif'],
        display: ['Inter', '"Helvetica Neue"', 'Arial', 'sans-serif'],
        serif: ['Georgia', '"Times New Roman"', 'serif'],
      },
      // Tailles de texte réglées par --text-scale (styles.scss) : réduites de 10 % sur tout le site.
      fontSize: {
        'xs': ['calc(0.75rem * var(--text-scale, 1))', { lineHeight: 'calc(1rem * var(--text-scale, 1))' }],
        'sm': ['calc(0.875rem * var(--text-scale, 1))', { lineHeight: 'calc(1.25rem * var(--text-scale, 1))' }],
        'base': ['calc(1rem * var(--text-scale, 1))', { lineHeight: 'calc(1.5rem * var(--text-scale, 1))' }],
        'lg': ['calc(1.125rem * var(--text-scale, 1))', { lineHeight: 'calc(1.75rem * var(--text-scale, 1))' }],
        'xl': ['calc(1.25rem * var(--text-scale, 1) * var(--title-scale, 1))', { lineHeight: 'calc(1.75rem * var(--text-scale, 1) * var(--title-scale, 1))' }],
        '2xl': ['calc(1.5rem * var(--text-scale, 1) * var(--title-scale, 1))', { lineHeight: 'calc(2rem * var(--text-scale, 1) * var(--title-scale, 1))' }],
        '3xl': ['calc(1.875rem * var(--text-scale, 1) * var(--title-scale, 1))', { lineHeight: 'calc(2.25rem * var(--text-scale, 1) * var(--title-scale, 1))' }],
        '4xl': ['calc(2.25rem * var(--text-scale, 1) * var(--title-scale, 1))', { lineHeight: 'calc(2.5rem * var(--text-scale, 1) * var(--title-scale, 1))' }],
        '5xl': ['calc(3rem * var(--text-scale, 1) * var(--title-scale, 1))', { lineHeight: '1' }],
        '6xl': ['calc(3.75rem * var(--text-scale, 1) * var(--title-scale, 1))', { lineHeight: '1' }],
        '7xl': ['calc(4.5rem * var(--text-scale, 1) * var(--title-scale, 1))', { lineHeight: '1' }],
        '8xl': ['calc(6rem * var(--text-scale, 1) * var(--title-scale, 1))', { lineHeight: '1' }],
        '9xl': ['calc(8rem * var(--text-scale, 1) * var(--title-scale, 1))', { lineHeight: '1' }],
      },
      // Pas d'effet « grossissement » au survol : il fait jouet plus que professionnel.
      scale: {
        105: '1',
        110: '1',
      },
    },
    // Rayons et ombres sobres sur tout le site (les classes existantes restent valides).
    borderRadius: {
      none: '0',
      sm: '4px',
      DEFAULT: '8px',
      md: '8px',
      lg: '12px',
      xl: '16px',
      '2xl': '20px',
      '3xl': '24px',
      full: '9999px',
    },
    boxShadow: {
      sm: '0 1px 2px rgba(13, 27, 45, 0.05)',
      DEFAULT: '0 1px 2px rgba(13, 27, 45, 0.06)',
      md: '0 1px 3px rgba(13, 27, 45, 0.08)',
      lg: '0 6px 20px rgba(13, 27, 45, 0.06)',
      xl: '0 12px 32px rgba(13, 27, 45, 0.08)',
      '2xl': '0 16px 40px rgba(13, 27, 45, 0.14)',
      inner: 'inset 0 1px 2px rgba(13, 27, 45, 0.06)',
      none: 'none',
    },
  },
  plugins: [],
};
