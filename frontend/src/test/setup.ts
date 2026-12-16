import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => cleanup())

// O jsdom não tem matchMedia.
window.matchMedia = (query) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  dispatchEvent: () => false,
})

// Nem ResizeObserver, que as dicas (tooltips) do Radix usam.
window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
