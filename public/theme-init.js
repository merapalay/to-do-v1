// Light is the default. A saved theme choice is honored before paint.
try {
  var storedTheme = localStorage.getItem('to-do.theme.v2')
  document.documentElement.dataset.theme =
    storedTheme === 'dark' || storedTheme === 'light' ? storedTheme : 'light'
} catch (error) {
  document.documentElement.dataset.theme = 'light'
}
