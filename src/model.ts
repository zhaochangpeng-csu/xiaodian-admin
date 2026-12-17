export interface Product {
  name: string
  description: string
  cents: number
  listed: number
  notice: string
  guide: string
  faq: string
  support: string
  available: number
}

export type OrderState = 'pending' | 'verifying' | 'delivered' | 'cancelled' | 'expired'

export interface Order {
  id: string
  name: string
  cents: number
  state: OrderState
  payer_note: string
  created: number
  expires: number
  paid_at: number | null
  delivered: number | null
  card_key: string | null
}

export interface Key {
  id: string
  token: string
}

export interface Receipt {
  order: Order
  now: number
}

export interface AdminOrder extends Order {
  item: number
  preview: string
}

export interface InventoryItem {
  id: number
  payload: string
  created: number
  state: 'available' | 'pending' | 'verifying' | 'delivered'
  orderId: string | null
}

export interface Dashboard {
  product: Product
  stats: {
    today: number
    revenue: number
    sold: number
    pending: number
    verifying: number
  }
  orders: AdminOrder[]
  inventory: InventoryItem[]
  more: boolean
}

export const labels: Record<OrderState, string> = {
  pending: '待付款',
  verifying: '待核验发卡',
  delivered: '已发货',
  cancelled: '已取消',
  expired: '已过期',
}

export const price = (n: number) => (n / 100).toFixed(2)

export const date = (n: number) =>
  new Date(n).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })

export interface ParsedCard {
  account: string
  password: string
  totp: string
}

export function parseCardKey(raw: string): ParsedCard | null {
  const parts = raw
    .trim()
    .split(/-{3,}/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (parts.length >= 3) {
    return {
      account: parts[0],
      password: parts[1],
      totp: parts.slice(2).join('---'),
    }
  }
  return null
}
