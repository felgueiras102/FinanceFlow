import { Car, Flag, House, Monitor, Send, Shield, type LucideIcon } from 'lucide-react'

/** Palavras-chave do nome (sem acentos, em minúsculas) e o ícone de cada uma. */
const RULES: [RegExp, LucideIcon][] = [
  [/emergencia/, Shield],
  [/ferias|viage/, Send],
  [/portatil|computador|\bpc\b/, Monitor],
  [/carro/, Car],
  [/casa/, House],
]

/** O ícone do cartão do objetivo, pelo nome. Sem palavra-chave conhecida, uma bandeira. */
export function goalIcon(name: string): LucideIcon {
  const plain = name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
  return RULES.find(([pattern]) => pattern.test(plain))?.[1] ?? Flag
}
