/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      colors: {
        rose: {
          DEFAULT: '#e07888',
          2: '#c86272',
          soft: '#fbeaed',
          line: '#f3c9d1',
        },
        sage: {
          DEFAULT: '#7aa56e',
          2: '#5c8a50',
          soft: '#eef5ec',
          line: '#cfe3c8',
        },
        lavender: {
          DEFAULT: '#9b8aae',
          soft: '#f3f0fa',
        },
        peach: {
          DEFAULT: '#e6a070',
        },
        background: '#faf7f4',
        'background-2': '#f3eee9',
        border: '#ece6df',
        'border-2': '#e1d9d0',
        text: '#2c2823',
        'text-2': '#6e655b',
      },
      borderRadius: {
        'sm': '10px',
      },
      boxShadow: {
        DEFAULT: '0 1px 3px rgba(44,40,35,0.05), 0 1px 2px rgba(44,40,35,0.04)',
        'lg': '0 10px 15px -3px rgba(44,40,35,0.05), 0 4px 6px -2px rgba(44,40,35,0.025)',
      },
    },
  },
  plugins: [],
};
