/** @type {import('tailwindcss').Config} */
const themeScale = (name) =>
  Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((s) => [s, `rgb(var(--${name}-${s}) / <alpha-value>)`]));

module.exports = {
  // STEP 1012004: Enable dark mode using class strategy
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    // STEP 020: Add xs breakpoint for very small screens
    screens: {
      'xs': '360px',
      'sm': '640px',
      'md': '768px',
      'lg': '1024px',
      'xl': '1280px',
      '2xl': '1536px',
    },
    extend: {
      // Pasul 041126: culorile negru/alb/gri citesc variabile CSS, ca temele (hartie, noapte albastra...) sa se aplice in toata aplicatia.
      // Valorile implicite (stilul „clasic") sunt cele din Tailwind; vezi `globals.css`.
      colors: {
        black: 'rgb(var(--c-black) / <alpha-value>)',
        white: 'rgb(var(--c-white) / <alpha-value>)',
        gray: themeScale('gray'),
        neutral: themeScale('neutral'),
        zinc: themeScale('zinc'),
      },
      // Typography system / Typografiesystem / Sistem tipografie
      // Cinzel for headings only, Cormorant Garamond for body text (has proper lowercase)
      // Cinzel nur für Überschriften, Cormorant Garamond für Fließtext (hat echte Kleinbuchstaben)
      // Cinzel doar pentru titluri, Cormorant Garamond pentru text body (are litere mici normale)
      fontFamily: {
        'cinzel': ['Cinzel', 'Georgia', 'Times New Roman', 'serif'],
        'sans': ['EB Garamond', 'Georgia', 'Times New Roman', 'serif'],
        'serif': ['EB Garamond', 'Georgia', 'Times New Roman', 'serif'],
        'mono': ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
        'display': ['Cinzel', 'Georgia', 'Times New Roman', 'serif'],
        'body': ['EB Garamond', 'Georgia', 'Times New Roman', 'serif'],
        'blog': ['Montserrat', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        // Versetul zilei pe ecranul Launcher (scris elegant) si scrisul de mana din Launcher 09
        'verse': ['Cormorant Garamond', 'EB Garamond', 'Georgia', 'Times New Roman', 'serif'],
        'hand': ['Caveat', 'Segoe Print', 'Bradley Hand', 'cursive'],
      },
      // Perfect typography scale (1.25 ratio) / Perfekte Typografie-Skala / Scală tipografie perfectă
      fontSize: {
        'xs': ['0.75rem', { lineHeight: '1.5', letterSpacing: '0.025em' }],
        'sm': ['0.875rem', { lineHeight: '1.5715', letterSpacing: '0.01em' }],
        'base': ['1rem', { lineHeight: '1.75', letterSpacing: '0' }],
        'lg': ['1.125rem', { lineHeight: '1.75', letterSpacing: '-0.01em' }],
        'xl': ['1.25rem', { lineHeight: '1.6', letterSpacing: '-0.01em' }],
        '2xl': ['1.5rem', { lineHeight: '1.5', letterSpacing: '-0.02em' }],
        '3xl': ['1.875rem', { lineHeight: '1.4', letterSpacing: '-0.02em' }],
        '4xl': ['2.25rem', { lineHeight: '1.3', letterSpacing: '-0.025em' }],
        '5xl': ['3rem', { lineHeight: '1.2', letterSpacing: '-0.025em' }],
        '6xl': ['3.75rem', { lineHeight: '1.1', letterSpacing: '-0.03em' }],
        '7xl': ['4.5rem', { lineHeight: '1.1', letterSpacing: '-0.03em' }],
        '8xl': ['6rem', { lineHeight: '1', letterSpacing: '-0.035em' }],
      },
      animation: {
        'float': 'float 6s ease-in-out infinite',
        'particle': 'particle 20s linear infinite',
        'fadeIn': 'fadeIn 0.6s ease-out',
        'slideUp': 'slideUp 0.5s ease-out',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'shimmer': 'shimmer 2s infinite linear',
        'spin-slow': 'spin 20s linear infinite',
        // Pasul A3: animație "heartbeat / pump" pentru butoane care trebuie să iasă în evidență
        'heartbeat': 'heartbeat 1.6s ease-in-out infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-20px)' },
        },
        particle: {
          '0%': { transform: 'translateY(100vh) translateX(0px)' },
          '100%': { transform: 'translateY(-100vh) translateX(100px)' },
        },
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        spin: {
          'from': { transform: 'rotate(0deg)' },
          'to': { transform: 'rotate(360deg)' },
        },
        // Bătaie de inimă: două pulsații scurte, apoi pauză
        heartbeat: {
          '0%, 40%, 100%': { transform: 'scale(1)' },
          '10%': { transform: 'scale(1.12)' },
          '20%': { transform: 'scale(1)' },
          '30%': { transform: 'scale(1.08)' },
        },
      },
      // Improved spacing for better rhythm / Verbesserter Abstand für besseren Rhythmus / Spațiere îmbunătățită
      spacing: {
        '18': '4.5rem',
        '88': '22rem',
        '128': '32rem',
      },
    },
  },
  plugins: [],
}
