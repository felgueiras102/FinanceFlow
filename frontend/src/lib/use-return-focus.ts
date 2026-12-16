import { useRef } from 'react'

/**
 * Para diálogos abertos sem DialogTrigger: ao fechar, devolve o foco ao botão que os abriu.
 * Sem isto, o Radix deixa o foco no body.
 */
export function useReturnFocus<T extends HTMLElement>() {
  const opener = useRef<T | null>(null)
  const onCloseAutoFocus = (event: Event) => {
    event.preventDefault()
    opener.current?.focus()
  }
  return { opener, onCloseAutoFocus }
}
