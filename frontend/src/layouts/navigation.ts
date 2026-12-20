import {
  ChartPie,
  Flag,
  House,
  List,
  Repeat,
  SlidersHorizontal,
  Target,
  Upload,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  /** A página usa o período (from e to) partilhado. */
  period?: boolean
  /** Outra secção que também destaca esta entrada. */
  also?: string
}

type NavGroup = {
  /** Título do grupo no menu; o primeiro grupo não tem. */
  label?: string
  items: NavItem[]
}

// Cada entrada entra quando a página existir, para nenhum link dar 404.
export const NAV_GROUPS: NavGroup[] = [
  {
    items: [
      { to: '/', label: 'Painel', icon: House, period: true },
      { to: '/transactions', label: 'Transações', icon: List, period: true },
      { to: '/accounts', label: 'Contas', icon: Wallet, also: '/transfers' },
      { to: '/budgets', label: 'Orçamentos', icon: Target },
      { to: '/recurrences', label: 'Recorrências', icon: Repeat },
      { to: '/goals', label: 'Objetivos', icon: Flag },
    ],
  },
  {
    label: 'Dados',
    items: [
      { to: '/imports', label: 'Importar CSV', icon: Upload },
      { to: '/reports', label: 'Relatórios', icon: ChartPie, period: true },
      { to: '/settings', label: 'Definições', icon: SlidersHorizontal },
    ],
  },
]

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items)

const isInSection = (pathname: string, section: string) =>
  pathname === section || (section !== '/' && pathname.startsWith(`${section}/`))

export const isCurrent = ({ to, also }: NavItem, pathname: string) =>
  isInSection(pathname, to) || (!!also && isInSection(pathname, also))
