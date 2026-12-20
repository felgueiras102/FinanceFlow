import * as React from 'react'

/** True while the window is at least `px` wide. Use it when content must exist once, not be hidden by CSS. */
export function useMinWidth(px: number) {
  const [matches, setMatches] = React.useState(() => window.innerWidth >= px)

  React.useEffect(() => {
    const mql = window.matchMedia(`(min-width: ${px}px)`)
    const onChange = () => setMatches(window.innerWidth >= px)
    mql.addEventListener('change', onChange)
    onChange()
    return () => mql.removeEventListener('change', onChange)
  }, [px])

  return matches
}
