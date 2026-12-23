import { render, screen } from '@testing-library/react'
import { toast } from 'sonner'
import { expect, test } from 'vitest'
import { Toaster } from './sonner'

test('a message is dark, can be closed and says how in Portuguese', async () => {
  render(<Toaster />)
  toast.success('Transação guardada.')

  expect(await screen.findByText('Transação guardada.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Fechar mensagem' })).toBeInTheDocument()
  const toaster = document.querySelector<HTMLElement>('[data-sonner-toaster]')!
  expect(toaster.style.getPropertyValue('--normal-bg')).toBe('var(--color-fundo-inverso)')
})
