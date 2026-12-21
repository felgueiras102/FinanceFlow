/** A primeira letra ou algarismo: "<b>QA</b>" dá "Q", "(Ana)" dá "A". */
const firstLetter = (word: string) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? ''

/**
 * As iniciais do avatar: do nome, quando há ("Ana Silva" → "AS"), senão do email
 * ("ana.silva@example.test" → "AS"). Só contam as palavras com letras ou algarismos, e as marcas
 * à volta (`<b>`, aspas, parênteses) não entram: "<b>QA</b> Tester" → "QT".
 */
export function initials(name: string | null | undefined, email: string) {
  const fromName = (name ?? '')
    .replace(/<[^>]*>/g, ' ')
    .split(/\s+/)
    .filter((word) => firstLetter(word))
  const words =
    fromName.length > 0
      ? fromName
      : email
          .split('@')[0]
          .split(/[._+-]+/)
          .filter((word) => firstLetter(word))
  // do nome: a primeira e a última palavra ("Ana Maria Silva" → "AS")
  const picked = fromName.length > 1 ? [words[0], words[words.length - 1]] : words.slice(0, 2)
  return picked.map(firstLetter).join('').toUpperCase() || '?'
}

/** "Ana Maria Silva" → "Ana". Sem nome, null. */
export const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] || null
