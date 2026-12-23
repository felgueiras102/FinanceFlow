import { SESSION_EXPIRED, type Problem } from '@/lib/api'

/**
 * As mensagens da API em português. A API escreve em inglês e só alguns erros trazem um `code`
 * estável: os outros reconhecem-se pelo texto (dos validadores do Symfony e das regras do domínio).
 */

const ACCOUNT_ARCHIVED = 'Esta conta está arquivada. Escolhe outra.'
const CATEGORY_ARCHIVED = 'Esta categoria está arquivada. Escolhe outra.'
const NOT_POSITIVE = 'Valor inválido. Usa um número maior do que zero.'
const INVALID_NUMBER = 'Valor inválido. Usa só números, com até 2 casas decimais.'
const REVERSED = 'Já foi estornada e não se pode mudar.'
const REVERSAL = 'É um estorno e não se pode mudar.'
const NOT_FOUND = 'Já não existe. Recarrega a página.'
const LOCKED = 'Este campo não se pode mudar.'

const BY_CODE: Record<string, string> = {
  CSRF_INVALID: SESSION_EXPIRED,
  EMAIL_NOT_VERIFIED: 'Confirma primeiro o teu email.',
  ACCOUNT_ARCHIVED,
  CATEGORY_NAME_TAKEN: 'Já existe uma categoria com este nome.',
}

const BY_TEXT: Record<string, string> = {
  // validadores do Symfony
  'This value should not be blank.': 'Preenche este campo.',
  'This value should not be null.': 'Preenche este campo.',
  'This value is not a valid email address.': 'Email inválido.',
  'This value is not a valid timezone.': 'Escolhe um fuso horário válido.',
  'This value is not a valid locale.': 'Escolhe um idioma válido.',
  'This value is not a valid currency.': 'Escolhe uma moeda válida.',
  'This value is not a valid date.': 'Data inválida.',
  'This is not a valid UUID.': 'Escolhe uma opção da lista.',
  'The value you selected is not a valid choice.': 'Escolhe uma opção da lista.',
  // contas
  'This IBAN is not valid.': 'Este IBAN não é válido. Confirma os dígitos.',
  'Use the last 4 digits of the card.': 'Escreve só os 4 últimos dígitos do cartão.',
  'Only credit cards have a credit limit.': 'Só os cartões de crédito têm limite.',
  'Only credit cards have card digits.': 'Só os cartões de crédito têm estes dígitos.',
  'Only checking and savings accounts have an IBAN.':
    'Só as contas à ordem e de poupança têm IBAN.',
  'The credit limit must be greater than zero.': 'O limite tem de ser maior do que zero.',
  'The credit limit must be positive and in the account currency.':
    'O limite tem de ser maior do que zero.',
  'Account is archived.': ACCOUNT_ARCHIVED,
  'Account not found.': 'Esta conta já não existe. Recarrega a página.',
  'Account currency must match your base currency.': 'A conta tem de usar a tua moeda base.',
  // categorias
  'Category is archived.': CATEGORY_ARCHIVED,
  'Target category is archived.': CATEGORY_ARCHIVED,
  'Category not found.': 'Esta categoria já não existe. Recarrega a página.',
  'Category kind does not match transaction type.': 'Escolhe uma categoria do mesmo tipo.',
  'Target category must have the same kind.': 'Escolhe uma categoria do mesmo tipo.',
  'Target category must be different from the archived one.': 'Escolhe outra categoria.',
  'Archive or move the subcategories first.': 'Arquiva ou move primeiro as subcategorias.',
  'A category cannot be its own parent.': 'Uma categoria não pode ser mãe dela própria.',
  'Parent must have the same kind.': 'A categoria-mãe tem de ser do mesmo tipo.',
  'Parent is archived.': 'A categoria-mãe está arquivada. Escolhe outra.',
  'Maximum depth is 2.': 'Uma subcategoria não pode ter subcategorias.',
  'A category with subcategories cannot become a subcategory.':
    'Uma categoria com subcategorias não pode passar a subcategoria.',
  // transações e transferências
  'Amount must be positive.': NOT_POSITIVE,
  'Transaction not found.': NOT_FOUND,
  'Transfer not found.': NOT_FOUND,
  'Reversed transactions cannot be edited.': REVERSED,
  'Reversed transfers cannot be edited.': REVERSED,
  'Transfer is already reversed.': REVERSED,
  'Reversals cannot be edited.': REVERSAL,
  'A reversal cannot be reversed.': REVERSAL,
  'Transfer legs are edited through the transfer.':
    'Faz parte de uma transferência. Muda-a nas transferências.',
  'Choose a different destination account.': 'Escolhe uma conta de destino diferente.',
  'Both accounts must use the same currency.': 'As duas contas têm de usar a mesma moeda.',
  // recorrências
  'endDate must be on or after startDate.': 'O fim não pode ser antes do início.',
  'dayOfMonth must be between 1 and 31.': 'Escolhe um dia entre 1 e 31.',
  'dayOfMonth only applies to MONTHLY and YEARLY rules.':
    'O dia do mês só se usa nas regras mensais e anuais.',
  'Ended rules cannot be changed. Create a new rule.':
    'Esta recorrência já terminou. Cria uma nova.',
  'Recurrence rule not found.': NOT_FOUND,
  // orçamentos e objetivos
  'Limit must be positive.': NOT_POSITIVE,
  'Budgets only apply to expense categories.': 'Só as categorias de despesa têm orçamento.',
  'A budget already exists for this category and month.':
    'Já existe um orçamento para esta categoria neste mês.',
  'Budget not found.': NOT_FOUND,
  'Target must be positive.': NOT_POSITIVE,
  'Contribution must be positive.': NOT_POSITIVE,
  'Account currency must match the goal currency.':
    'A conta tem de usar a mesma moeda do objetivo.',
  'The currency cannot be changed.': 'A moeda não se pode mudar.',
  'The goal currency cannot be changed.': 'A moeda não se pode mudar.',
  'Savings goal not found.': 'Este objetivo já não existe. Recarrega a página.',
  // conta de utilizador
  'This password appeared in a data breach. Choose another one.':
    'Esta palavra-passe já apareceu numa fuga de dados. Escolhe outra.',
  'Wrong password.': 'A palavra-passe não está certa.',
}

/** Mensagens com valores lá dentro, ou com mais do que uma forma. */
const BY_PATTERN: [RegExp, (...values: string[]) => string][] = [
  [
    /^This value is too long\. It should have (\d+) characters? or less\.$/,
    (max) => `Demasiado longo: usa no máximo ${max} caracteres.`,
  ],
  [
    /^This value is too short\. It should have (\d+) characters? or more\.$/,
    (min) => `Demasiado curto: usa pelo menos ${min} caracteres.`,
  ],
  [
    /^This value should be between (\S+) and (\S+)\.$/,
    (min, max) => `Escolhe um valor entre ${min} e ${max}.`,
  ],
  [/^Use a positive decimal such as /, () => NOT_POSITIVE],
  [/^Use a decimal such as /, () => INVALID_NUMBER],
  [/^from must be on or after /, () => 'Escolhe uma data mais recente.'],
  [/^Th(is field|e accounts?|e category|e month) cannot be changed\./, () => LOCKED],
  [
    /^Base currency cannot change/,
    () => 'A moeda base já não pode mudar: tens contas, transações, orçamentos ou objetivos.',
  ],
]

/** A tradução de uma mensagem da API, ou undefined se não a conhecemos. */
export function translateMessage(message: string): string | undefined {
  // Object.hasOwn: um texto como "constructor" não pode encontrar nada
  if (Object.hasOwn(BY_TEXT, message)) return BY_TEXT[message]
  for (const [pattern, text] of BY_PATTERN) {
    const match = pattern.exec(message)
    if (match) return text(...match.slice(1))
  }
  return undefined
}

/** O que dizer de um erro que não é de um campo, ou undefined se não o conhecemos. */
export function translateProblem({ status, code, detail }: Problem): string | undefined {
  // sem resposta da API, o texto é nosso (lib/api) e já está em português
  if (status === 0) return detail
  if (code && Object.hasOwn(BY_CODE, code)) return BY_CODE[code]
  return detail && translateMessage(detail)
}
