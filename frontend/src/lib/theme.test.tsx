import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useTheme } from './theme'
import { ThemeProvider } from './ThemeProvider'

let systemDark = false
let notifySystemChange = () => {}

function ThemeButtons() {
  const { theme, setTheme } = useTheme()
  return (
    <>
      <p>{theme}</p>
      <button onClick={() => setTheme('dark')}>escuro</button>
      <button onClick={() => setTheme('light')}>claro</button>
    </>
  )
}

const renderTheme = () =>
  render(
    <ThemeProvider>
      <ThemeButtons />
    </ThemeProvider>,
  )

beforeEach(() => {
  localStorage.clear()
  systemDark = false
  vi.spyOn(window, 'matchMedia').mockImplementation(
    () =>
      ({
        get matches() {
          return systemDark
        },
        addEventListener: (_: string, listener: () => void) => (notifySystemChange = listener),
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
})

afterEach(() => {
  vi.restoreAllMocks()
  document.documentElement.classList.remove('dark')
})

test('applies the chosen theme and remembers it', async () => {
  renderTheme()
  expect(screen.getByText('system')).toBeInTheDocument()
  expect(document.documentElement).not.toHaveClass('dark')

  await userEvent.click(screen.getByRole('button', { name: 'escuro' }))
  expect(document.documentElement).toHaveClass('dark')
  expect(localStorage.getItem('theme')).toBe('dark')

  cleanup()
  renderTheme()
  expect(screen.getByText('dark')).toBeInTheDocument()
})

test('follows the operating system until a theme is chosen', async () => {
  systemDark = true
  renderTheme()
  expect(document.documentElement).toHaveClass('dark')

  systemDark = false
  act(() => notifySystemChange())
  expect(document.documentElement).not.toHaveClass('dark')

  await userEvent.click(screen.getByRole('button', { name: 'claro' }))
  systemDark = true
  act(() => notifySystemChange())
  expect(document.documentElement).not.toHaveClass('dark')
})

test('ignores an unknown stored value', () => {
  localStorage.setItem('theme', 'purple')
  renderTheme()
  expect(screen.getByText('system')).toBeInTheDocument()
})
