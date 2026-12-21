/**
 * As iniciais do avatar: do nome, quando há ("Ana Silva" → "AS"), senão do email
 * ("ana.silva@example.test" → "AS").
 */
export function initials(name: string | null | undefined, email: string) {
  const words = name?.trim() ? name.trim().split(/\s+/) : email.split('@')[0].split(/[._+-]+/)
  // do nome: a primeira e a última palavra ("Ana Maria Silva" → "AS")
  const picked =
    name?.trim() && words.length > 1 ? [words[0], words[words.length - 1]] : words.slice(0, 2)
  return picked
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase()
}

/** "Ana Maria Silva" → "Ana". Sem nome, null. */
export const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] || null
