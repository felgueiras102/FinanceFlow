/**
 * Espera que a API responda, ou falhe, antes de abrir a app. Num alojamento grátis o servidor pode
 * estar a dormir e demorar um minuto: se demora, `onWaiting` mostra porquê em vez de uma página branca.
 */
export async function whenApiAnswers(
  answer: Promise<unknown>,
  onWaiting: () => void,
  patience = 2500,
): Promise<void> {
  const timer = setTimeout(onWaiting, patience)
  try {
    await answer
  } catch {
    /* API em baixo: a app abre na mesma e cada página explica o que falhou */
  } finally {
    clearTimeout(timer)
  }
}
