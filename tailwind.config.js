// Конфигурация Tailwind для сборки css/app.css (те же цвета и шрифт, что раньше были в index.html).
// Сборка:  npx tailwindcss@3.4.17 -c tailwind.config.js -i css/input.css -o css/app.css --minify
// css/app.css нужно пересобирать, если в index.html или js/*.js появился новый класс Tailwind.
module.exports = {
  darkMode: 'class',
  content: ['./index.html', './js/*.js'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'] },
      colors: { oled: '#000000', card: '#1C1C1E', elevated: '#2C2C2E', lime: '#CCFF00', iosBlue: '#0A84FF' }
    }
  }
};
