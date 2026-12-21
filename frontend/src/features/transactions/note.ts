/**
 * "Pingo Doce · compras da semana" → ["Pingo Doce", "compras da semana"]: o que vem depois do
 * primeiro " · " é a nota. Sem ele, não há nota.
 */
export function splitNote(description: string): [string, string | undefined] {
  const at = description.indexOf(' · ')
  if (at <= 0) return [description, undefined]
  const note = description.slice(at + 3).trim()
  return [description.slice(0, at), note || undefined]
}
