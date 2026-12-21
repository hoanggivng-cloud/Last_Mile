import { formatEther } from 'viem'
import { getLang } from './i18n'

export function formatEth(wei: bigint, digits = 5) {
  const value = Number(formatEther(wei))
  return `${value.toFixed(digits)} ETH`
}

export function shortAddress(value: string) {
  if (!value || /^0x0{40}$/i.test(value)) return '—'
  return `${value.slice(0, 6)}…${value.slice(-4)}`
}

export function orderCode(orderId: bigint) {
  return `#DE-${orderId.toString().padStart(4, '0')}`
}

const pad = (n: number) => n.toString().padStart(2, '0')
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function toDate(sec: bigint) {
  return new Date(Number(sec) * 1000)
}

/** VI: 20/12/2026 · EN: 20 Dec 2026 */
export function formatDate(sec: bigint) {
  if (sec === 0n) return '—'
  const d = toDate(sec)
  return getLang() === 'en'
    ? `${d.getDate()} ${MONTHS_EN[d.getMonth()]} ${d.getFullYear()}`
    : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** VI: 20/12/2026 08:15 · EN: 20 Dec 2026, 08:15 */
export function formatDateTime(sec: bigint) {
  if (sec === 0n) return '—'
  const d = toDate(sec)
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  return getLang() === 'en' ? `${formatDate(sec)}, ${hm}` : `${formatDate(sec)} ${hm}`
}

/** VI: 20/12 08:15 · EN: 20 Dec, 08:15 */
export function formatShortDateTime(sec: bigint) {
  if (sec === 0n) return '—'
  const d = toDate(sec)
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  return getLang() === 'en'
    ? `${d.getDate()} ${MONTHS_EN[d.getMonth()]}, ${hm}`
    : `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${hm}`
}

/** VI: "3 ngày 4 giờ" · EN: "3 d 4 h" */
export function formatDuration(totalSec: bigint) {
  let s = totalSec < 0n ? -totalSec : totalSec
  const days = s / 86400n
  s %= 86400n
  const hours = s / 3600n
  s %= 3600n
  const minutes = s / 60n
  const seconds = s % 60n
  const en = getLang() === 'en'
  if (days > 0n) return en ? `${days} d ${hours} h` : `${days} ngày ${hours} giờ`
  if (hours > 0n) return en ? `${hours} h ${minutes} min` : `${hours} giờ ${minutes} phút`
  return en ? `${minutes} min ${pad(Number(seconds))} s` : `${minutes} phút ${pad(Number(seconds))} giây`
}

export function formatPercentBps(bps: bigint) {
  return `${(Number(bps) / 100).toFixed(1)}%`
}
