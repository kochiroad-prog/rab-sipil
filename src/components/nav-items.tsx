import type { ElementType } from 'react'
import {
  LayoutGrid,
  Building2,
  Sparkles,
  Calculator,
  BrickWall,
  Truck,
  HardHat,
  Layers3,
  DraftingCompass,
  Drill,
  ReceiptText,
  Wallet,
  ShoppingCart,
  Smartphone,
  ChartColumnIncreasing,
  Building,
  MessageCircleMore,
} from 'lucide-react'

export type NavItem = { href: string; label: string; icon: ElementType; exact?: boolean }

export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Utama',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: LayoutGrid },
      { href: '/projects', label: 'Proyek', icon: Building2 },
      { href: '/estimator', label: 'AI Estimator', icon: Sparkles },
    ],
  },
  {
    group: 'Database',
    items: [
      { href: '/ahsp', label: 'Database AHSP', icon: Calculator },
      { href: '/materials', label: 'Material', icon: BrickWall },
      { href: '/suppliers', label: 'Supplier', icon: Truck },
      { href: '/labours', label: 'Tenaga Kerja', icon: HardHat },
      { href: '/templates', label: 'Template', icon: Layers3 },
      { href: '/volume-recipes', label: 'Resep Volume', icon: DraftingCompass },
    ],
  },
  {
    group: 'Purchasing',
    items: [
      { href: '/purchasing', label: 'Belanja Proyek', icon: ShoppingCart, exact: true },
      { href: '/purchasing/po', label: 'PO & Invoice', icon: ReceiptText },
      { href: '/purchasing/pembayaran', label: 'Pembayaran', icon: Wallet },
      { href: '/keuangan', label: 'Keuangan (HP)', icon: Smartphone },
    ],
  },
  {
    group: 'Operasional',
    items: [
      { href: '/equipment', label: 'Peralatan', icon: Drill },
      { href: '/laporan', label: 'Laporan', icon: ChartColumnIncreasing },
    ],
  },
  {
    group: 'Pengaturan',
    items: [
      { href: '/settings/company', label: 'Profil Perusahaan', icon: Building },
      { href: '/settings/whatsapp', label: 'WhatsApp', icon: MessageCircleMore },
    ],
  },
]

/** Pill navigasi utama di header (seperti tab di referensi). */
export const TOP_TABS: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutGrid },
  { href: '/projects', label: 'Proyek', icon: Building2 },
  { href: '/estimator', label: 'AI Estimator', icon: Sparkles },
  { href: '/laporan', label: 'Laporan', icon: ChartColumnIncreasing },
]

export function isActivePath(pathname: string, href: string, exact = false) {
  return pathname === href || (!exact && pathname.startsWith(`${href}/`))
}
