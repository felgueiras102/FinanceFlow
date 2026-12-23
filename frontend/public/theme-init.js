// Aplica o tema antes de a app arrancar, para não haver um flash do tema claro (ver src/lib/theme.ts).
// Num ficheiro, e não inline no index.html, para respeitar a CSP de produção (script-src 'self').
;(function () {
  var theme = localStorage.getItem('theme')
  var systemDark = matchMedia('(prefers-color-scheme: dark)').matches
  if (theme === 'dark' || (theme === 'system' && systemDark)) {
    document.documentElement.classList.add('dark')
  }
})()
