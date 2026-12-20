import {
  ChartPie,
  Flag,
  House,
  List,
  Repeat,
  Target,
  Upload,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  /** A página usa o período (from e to) partilhado. */
  period?: boolean
  /** Outra secção que também destaca esta entrada. */
  also?: string
}

// Cada entrada entra quando a página existir, para nenhum link dar 404.
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Painel', icon: House, period: true },
  { to: '/transactions', label: 'Transações', icon: List, period: true },
  { to: '/accounts', label: 'Contas', icon: Wallet, also: '/transfers' },
  { to: '/budgets', label: 'Orçamentos', icon: Target },
  { to: '/recurrences', label: 'Recorrências', icon: Repeat },
  { to: '/goals', label: 'Objetivos', icon: Flag },
  { to: '/imports', label: 'Importar CSV', icon: Upload },
  { to: '/reports', label: 'Relatórios', icon: ChartPie, period: true },
]

const isInSection = (pathname: string, section: string) =>
  pathname === section || (section !== '/' && pathname.startsWith(`${section}/`))

export const isCurrent = ({ to, also }: NavItem, pathname: string) =>
  isInSection(pathname, to) || (!!also && isInSection(pathname, also))
