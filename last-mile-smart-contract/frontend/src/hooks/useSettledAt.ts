import { useEffect, useState } from 'react'
import { disputeOpenedAt, hadDispute, isSettled } from '../lib/orderModel'
import { activeChain, contractAddress, publicClient, sepoliaChain, type OrderDetails } from './useDeliveryContract'

// Su kien co san trong DeliveryContract.sol; struct Order khong luu moc quyet toan nen phai doc tu log.
const statusUpdatedEvent = {
  type: 'event',
  name: 'StatusUpdated',
  inputs: [
    { name: 'orderId', type: 'uint256', indexed: true },
    { name: 'status', type: 'uint8', indexed: false },
    { name: 'timestamp', type: 'uint256', indexed: false },
  ],
} as const

// RPC cong khai cua Sepolia chi cho doc toi da 50.000 block moi lan.
const LOG_RANGE = 49_999n
const SEPOLIA_SLOT_SECONDS = 12n

async function readSettledAt(orderId: bigint, status: number, after: bigint): Promise<bigint | null> {
  const latest = await publicClient.getBlock()
  let from = 0n
  if (activeChain.id === sepoliaChain.id) {
    // Moi block cach nhau it nhat 12 giay, nen moc nay luon nam truoc su kien can tim.
    const back = (latest.timestamp - after) / SEPOLIA_SLOT_SECONDS + 1n
    from = latest.number > back ? latest.number - back : 0n
  }
  for (; from <= latest.number; from += LOG_RANGE + 1n) {
    const end = from + LOG_RANGE
    const logs = await publicClient.getLogs({
      address: contractAddress,
      event: statusUpdatedEvent,
      args: { orderId },
      fromBlock: from,
      toBlock: end < latest.number ? end : latest.number,
    })
    const hit = logs.find((log) => log.args.status === status)
    if (hit?.args.timestamp !== undefined) return hit.args.timestamp
  }
  return null
}

/** Thoi diem don duoc quyet toan (hoan thanh / huy / chia doi); null khi chua quyet toan hoac chua doc duoc. */
export function useSettledAt(order: OrderDetails): bigint | null {
  const [found, setFound] = useState<{ key: string; at: bigint | null } | null>(null)
  const { orderId, status, createdAt } = order
  const settled = isSettled(order)
  const after = [createdAt, order.assignedAt, order.pickupTime, order.deliveredAt, hadDispute(order) ? disputeOpenedAt(order) : 0n].reduce(
    (max, at) => (at > max ? at : max),
    0n,
  )
  const key = `${orderId}-${createdAt}-${status}`

  useEffect(() => {
    if (!settled) return
    let active = true
    readSettledAt(orderId, status, after)
      .then((at) => active && setFound({ key, at }))
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [settled, orderId, status, after, key])

  return found?.key === key ? found.at : null
}
