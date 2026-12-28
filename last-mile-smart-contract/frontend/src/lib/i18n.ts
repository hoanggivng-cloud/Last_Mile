// Ngon ngu giao dien VI/EN. Trang thai ngon ngu la mot store nho o cap module:
// - L(vi, en) tra ve chuoi theo ngon ngu hien hanh (dung ca trong lib/hook khong phai component);
// - useLang() de App re-render toan bo cay khi doi ngon ngu.
// Ngon ngu duoc nho trong localStorage va dong bo vao <html lang>.
import { useSyncExternalStore } from 'react'

export type Lang = 'vi' | 'en'

const STORAGE_KEY = 'deliveryescrow.lang'
const listeners = new Set<() => void>()

function readInitial(): Lang {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'vi' || saved === 'en') return saved
  } catch {
    // localStorage co the bi chan (che do rieng tu): dung mac dinh.
  }
  return 'vi'
}

let current: Lang = typeof window === 'undefined' ? 'vi' : readInitial()
if (typeof document !== 'undefined') document.documentElement.lang = current

export function getLang(): Lang {
  return current
}

export function setLang(next: Lang) {
  if (next === current) return
  current = next
  try {
    window.localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // bo qua
  }
  document.documentElement.lang = next
  listeners.forEach((fn) => fn())
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, getLang)
}

/** Chon ban dich theo ngon ngu hien hanh. */
export function L<T>(vi: T, en: T): T {
  return current === 'en' ? en : vi
}

/** Thuat ngu chuan dung thong nhat tren moi man hinh. */
export const term = {
  get buyer() {
    return L('Người mua', 'Buyer')
  },
  get seller() {
    return L('Người bán', 'Seller')
  },
  get shipper() {
    return L('Người giao hàng', 'Shipper')
  },
  get owner() {
    return L('Quản trị viên', 'Owner')
  },
  get serviceFee() {
    return L('Phí dịch vụ giao hàng', 'Delivery Service Fee')
  },
  get platformFee() {
    return L('Phí nền tảng', 'Platform Fee')
  },
  get netEscrow() {
    return L('Ký quỹ ròng', 'Net Escrow')
  },
  get bond() {
    return L('Tiền bảo chứng tranh chấp', 'Dispute Bond')
  },
  get withdrawable() {
    return L('Số dư có thể rút', 'Withdrawable Balance')
  },
  get settlement() {
    return L('Quyết toán', 'Settlement')
  },
  get evidenceRef() {
    return L('Tham chiếu chứng cứ', 'Evidence Reference')
  },
  get sending() {
    return L('Đang gửi giao dịch…', 'Sending transaction…')
  },
}
