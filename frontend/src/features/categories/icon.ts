import {
  Banknote,
  Bus,
  Car,
  Droplet,
  Fuel,
  Heart,
  House,
  KeyRound,
  Plug,
  ShoppingCart,
  Tag,
  Ticket,
  Utensils,
  UtensilsCrossed,
  Wallet,
  Wifi,
  type LucideIcon,
} from 'lucide-react'

// A API não guarda ícones: estes são os das categorias criadas no registo
// (backend/config/default_categories.yaml).
const ICONS = new Map<string, LucideIcon>([
  ['Casa', House],
  ['Renda', KeyRound],
  ['Eletricidade', Plug],
  ['Água', Droplet],
  ['Internet', Wifi],
  ['Alimentação', Utensils],
  ['Supermercado', ShoppingCart],
  ['Restaurantes', UtensilsCrossed],
  ['Transportes', Car],
  ['Combustível', Fuel],
  ['Transportes públicos', Bus],
  ['Saúde', Heart],
  ['Lazer', Ticket],
  ['Salário', Wallet],
  ['Outros rendimentos', Banknote],
])

export const categoryIcon = (name: string): LucideIcon => ICONS.get(name) ?? Tag
