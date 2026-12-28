import { useMemo, useState } from 'react'
import { OrderListItem } from '../components/OrderListItem'
import { DisputeComparison, DisputePhases, EscrowLedger, LifecycleRail, OrderHeading, Participants, TimelineTable } from '../components/OrderPanels'
import { DetailBody, Fact, MasterDetail, WithdrawFact, WorkspaceBar } from '../components/Workspace'
import { Button, Card, Dialog, EmptyState } from '../components/ui'
import { OrderStatus, type DeliveryHook, type OrderDetails } from '../hooks/useDeliveryContract'
import { useOrderActionDialog } from '../hooks/useOrderActionDialog'
import { cx } from '../lib/cx'
import { formatDateTime, formatEth, formatPercentBps, orderCode, shortAddress } from '../lib/format'
import { L, term } from '../lib/i18n'
import { hadDispute, initiatorRole, orderActions, resolveWindow, roleLabels } from '../lib/orderModel'

export function OwnerDisputeWorkstation({ contract }: { contract: DeliveryHook }) {
  const cases = useMemo(
    () =>
      contract.allOrders
        .filter(hadDispute)
        .sort((a, b) => {
          // Dang tranh chap len truoc, trong nhom sap theo han gan nhat.
          const pa = a.status === OrderStatus.DISPUTED ? 0 : 1
          const pb = b.status === OrderStatus.DISPUTED ? 0 : 1
          if (pa !== pb) return pa - pb
          return Number(pa === 0 ? a.disputeDeadline - b.disputeDeadline : b.disputeDeadline - a.disputeDeadline)
        }),
    [contract.allOrders],
  )
  const pending = cases.filter((o) => o.status === OrderStatus.DISPUTED)
  const [selectedId, setSelectedId] = useState<bigint | null>(null)
  const selected = cases.find((o) => o.orderId === selectedId) ?? cases[0]

  const [showDetail, setShowDetail] = useState(false)

  return (
    <>
      <WorkspaceBar
        hideOnPhone={showDetail && cases.length > 0}
        title={L('Xử lý tranh chấp', 'Dispute resolution')}
        facts={
          <>
            <Fact label={L('Trạng thái hợp đồng', 'Contract status')}>
              <span className={cx('font-body text-body-md', contract.paused ? 'text-error' : 'text-success')}>{contract.paused ? L('Tạm dừng', 'Paused') : L('Đang hoạt động', 'Active')}</span>
            </Fact>
            <Fact label={term.platformFee}>{contract.platformFeeRate === null ? '—' : formatPercentBps(contract.platformFeeRate)}</Fact>
            <WithdrawFact contract={contract} label={L('Phí có thể rút', 'Withdrawable fees')} />
          </>
        }
      />
      {cases.length === 0 ? (
        <main className="flex-1 p-md lg:p-xl">
          <EmptyState>
            {L(
              'Chưa có tranh chấp nào. Tranh chấp xuất hiện khi Người mua hoặc Người giao hàng mở trong 48 giờ sau khi giao.',
              'No disputes yet. They appear when the Buyer or Shipper raises one within 48 hours of delivery.',
            )}
          </EmptyState>
        </main>
      ) : (
        <MasterDetail
          showDetail={showDetail}
          onBack={() => setShowDetail(false)}
          backLabel={L('Danh sách hồ sơ', 'All cases')}
          list={
            <div className="flex-1 md:min-h-0 md:overflow-y-auto">
              {(
                [
                  [L('Chờ phân xử', 'Awaiting a ruling'), pending],
                  [L('Đã quyết toán', 'Settled'), cases.filter((o) => o.status !== OrderStatus.DISPUTED)],
                ] as [string, OrderDetails[]][]
              ).map(([title, group]) => (
                <section key={title}>
                  <h2 className="sticky top-0 px-md py-2 bg-surface-muted border-b border-border flex justify-between font-body text-label-md text-on-surface-muted">
                    {title}
                    <span className="font-mono text-mono-sm">{group.length}</span>
                  </h2>
                  <div className="divide-y divide-border border-b border-border">
                    {group.length === 0 ? <p className="px-md py-3 font-body text-body-sm text-on-surface-muted">{L('Không có hồ sơ.', 'No cases.')}</p> : null}
                    {group.map((o) => {
                      const who = initiatorRole(o)
                      return (
                        <OrderListItem
                          key={o.orderId.toString()}
                          order={o}
                          now={contract.nowSec}
                          amount={o.amount}
                          active={selected?.orderId === o.orderId}
                          attention={resolveWindow(o, contract.nowSec).ok}
                          note={L(`${who ? roleLabels[who] : '—'} mở tranh chấp`, `Raised by the ${who ? roleLabels[who] : '—'}`)}
                          onClick={() => {
                            setSelectedId(o.orderId)
                            setShowDetail(true)
                          }}
                        />
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          }
          detail={selected ? <CaseReview key={selected.orderId.toString()} contract={contract} order={selected} /> : null}
        />
      )}
    </>
  )
}

function CaseReview({ contract, order }: { contract: DeliveryHook; order: OrderDetails }) {
  // Khong chon san ben thang: Quan tri vien phai chu dong chon.
  const [verdict, setVerdict] = useState<'buyer' | 'shipper' | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const { open, dialog } = useOrderActionDialog(contract)
  const now = contract.nowSec
  const who = initiatorRole(order)
  const isOpen = order.status === OrderStatus.DISPUTED
  const resolveState = resolveWindow(order, now)
  const busy = contract.busyAction !== null
  const payout = order.amount + order.disputeBond
  const shipperHalf = order.amount / 2n
  const buyerHalf = order.amount - shipperHalf
  const winnerAddr = verdict === 'shipper' ? order.shipper : order.buyer
  const winnerLabel = verdict === 'shipper' ? L('Người giao hàng thắng', 'Rule for the Shipper') : L('Người mua thắng', 'Rule for the Buyer')
  const otherActions = orderActions(order, 'owner', { wallet: contract.walletAddress, now })

  const resolve = async () => {
    if (!verdict) return
    const ok = await contract.resolveDispute(order.orderId, verdict === 'buyer')
    if (ok) setConfirmOpen(false)
  }

  return (
    <DetailBody>
      <OrderHeading order={order} amountLabel={isOpen ? L('Ký quỹ ròng và bảo chứng', 'Net Escrow and bond') : term.netEscrow} amount={isOpen ? payout : order.amount} />
      {isOpen ? (
        <Card title={L('Thời hạn phân xử', 'Ruling timeline')}>
          <DisputePhases order={order} now={now} />
        </Card>
      ) : (
        <LifecycleRail order={order} />
      )}
      <DisputeComparison order={order} />

      {isOpen ? (
        <section className="bg-surface border border-border-strong border-l-4 border-l-primary rounded-md p-md lg:p-5 flex flex-col gap-md">
          <div>
            <h3 className="font-body text-title-lg text-on-surface">{L('Phán quyết', 'Ruling')}</h3>
            <p className="font-body text-body-md text-on-surface-muted">{L('Bên thắng nhận toàn bộ ký quỹ ròng và tiền bảo chứng. Không thể thay đổi sau khi ghi nhận.', 'The winner receives all Net Escrow and the bond. This cannot be changed once recorded.')}</p>
          </div>
          <fieldset className="m-0 p-0 border-0 grid grid-cols-1 @min-[620px]:grid-cols-2 gap-md">
            <legend className="sr-only">{L('Chọn bên thắng', 'Choose the winner')}</legend>
            {(['buyer', 'shipper'] as const).map((v) => (
              <label key={v} className={cx('rounded-sm cursor-pointer p-md flex gap-3 border', verdict === v ? 'border-primary bg-surface-muted ring-1 ring-primary' : 'border-border-strong hover:bg-background')}>
                <input type="radio" name="verdict" checked={verdict === v} onChange={() => setVerdict(v)} className="mt-1 w-4 h-4 accent-primary shrink-0" />
                <span className="flex-1 min-w-0 flex flex-col gap-1">
                  <span className="font-body text-title-lg text-on-surface">{v === 'buyer' ? L('Người mua thắng', 'Buyer wins') : L('Người giao hàng thắng', 'Shipper wins')}</span>
                  <span className="font-mono text-headline-md text-on-surface">{formatEth(payout)}</span>
                  <span className="font-body text-body-sm text-on-surface-muted">
                    {L(`Ghi có cho ${roleLabels[v]}. Đơn chuyển sang ${v === 'buyer' ? 'Đã hủy' : 'Hoàn thành'}. `, `Credited to the ${roleLabels[v]}. The order becomes ${v === 'buyer' ? 'Cancelled' : 'Completed'}. `)}
                    {who === v ? L('Bảo chứng được hoàn cho bên mở tranh chấp.', 'The bond returns to the initiator.') : L('Bên mở tranh chấp mất tiền bảo chứng.', 'The initiator forfeits the bond.')}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <p className="font-body text-body-sm text-on-surface-muted">
            {L(
              `Nếu không phán quyết trước ${formatDateTime(order.disputeDeadline)}: chia ký quỹ ròng, Người mua ${formatEth(buyerHalf)} và Người giao hàng ${formatEth(shipperHalf)}; bảo chứng ${formatEth(order.disputeBond)} hoàn cho ${who ? roleLabels[who] : ''}.`,
              `Without a ruling by ${formatDateTime(order.disputeDeadline)}: Net Escrow is split, ${formatEth(buyerHalf)} to the Buyer and ${formatEth(shipperHalf)} to the Shipper; the ${formatEth(order.disputeBond)} bond returns to the ${who ? roleLabels[who] : ''}.`,
            )}
          </p>
          <div className="flex flex-col @min-[620px]:flex-row @min-[620px]:items-center justify-between gap-3 border-t border-border pt-md">
            <span className={cx('font-body text-body-md', resolveState.ok ? 'text-on-surface-muted' : 'text-warning')}>
              {resolveState.ok ? (verdict ? L(`Đã chọn: ${winnerLabel}`, `Selected: ${winnerLabel}`) : L('Chọn một bên để ghi nhận phán quyết.', 'Choose a side to record the ruling.')) : resolveState.reason}
            </span>
            <Button size="lg" className="shrink-0" disabled={!verdict || !resolveState.ok || contract.writeBlocked} onClick={() => setConfirmOpen(true)}>
              {L('Ghi nhận phán quyết', 'Record verdict')}
            </Button>
          </div>
          {otherActions
            .filter((a) => !a.disabledReason)
            .map((a) => (
              <Button key={a.kind} variant="secondary" disabled={contract.writeBlocked} onClick={() => open(order, a)}>
                {a.label}
              </Button>
            ))}
        </section>
      ) : null}

      <EscrowLedger order={order} />
      <div className="grid gap-md lg:gap-5 @min-[720px]:grid-cols-2 items-start">
        <Participants order={order} you="owner" />
        <TimelineTable order={order} />
      </div>

      <Dialog
        open={confirmOpen}
        title={L(`Xác nhận phán quyết cho ${orderCode(order.orderId)}`, `Confirm verdict for ${orderCode(order.orderId)}`)}
        onClose={() => setConfirmOpen(false)}
        width="max-w-[28rem]"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              {L('Quay lại', 'Back')}
            </Button>
            <Button disabled={contract.writeBlocked} onClick={resolve}>
              {busy ? term.sending : L('Ký và gửi giao dịch', 'Sign and send transaction')}
            </Button>
          </>
        }
      >
        <p className="font-body text-body-md text-on-surface">
          {L('Bạn chọn:', 'You selected:')} <strong>{winnerLabel}</strong>.{' '}
          {L(
            `${formatEth(payout)} sẽ được ghi vào số dư có thể rút của ${shortAddress(winnerAddr)}. Phán quyết được ghi lên hợp đồng và không thể thay đổi.`,
            `${formatEth(payout)} will be credited to the Withdrawable Balance of ${shortAddress(winnerAddr)}. The verdict is written to the contract and cannot be changed.`,
          )}
        </p>
      </Dialog>
      {dialog}
    </DetailBody>
  )
}
