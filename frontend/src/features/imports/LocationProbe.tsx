import { useLocation } from 'react-router'

/** Só para os testes: o endereço atual, para ver para onde o assistente foi. */
export function LocationProbe() {
  const { pathname, search } = useLocation()
  return <output data-testid="location">{pathname + search}</output>
}
