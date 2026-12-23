import { createContext, useContext } from 'react'

const THEMES = ['light', 'dark', 'system'] as const
export type Theme = (typeof THEMES)[number]

export const ThemeContext = createContext<{
  theme: Theme
  setTheme: (theme: Theme) => void
} | null>(null)

export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used inside ThemeProvider')
  return context
}

/** O script no index.html lê a mesma chave, para aplicar o tema antes de a app arrancar. */
export const THEME_KEY = 'theme'

/** Sem escolha, o claro (Figma "Definições"). */
export function storedTheme(): Theme {
  const stored = localStorage.getItem(THEME_KEY)
  return THEMES.find((theme) => theme === stored) ?? 'light'
}
