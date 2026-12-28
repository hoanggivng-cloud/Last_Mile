import { useState } from 'react'
import { AppHeader, Chip } from './components/AppHeader'
import { DataStatePanel } from './components/DataState'
import { Button, NoticeToast } from './components/ui'
import { useDeliveryContract } from './hooks/useDeliveryContract'
import { useRole } from './hooks/useRole'
import { formatEthOrDash, formatPercentBps, shortAddress } from './lib/format'
import { BuyerWorkspace } from './screens/BuyerWorkspace'
import { ConnectGate, NetworkBanners } from './screens/ConnectGate'
import { OwnerDisputeWorkstation } from './screens/OwnerDisputeWorkstation'
import { SellerDispatchDesk } from './screens/SellerDispatchDesk'
import { ShipperMobile } from './screens/ShipperMobile'
import { L, term, useLang } from './lib/i18n'

function App() {
  // Doc ngon ngu o goc de doi VI/EN la re-render toan bo cay.
  useLang()
  const contract = useDeliveryContract()
  // 'stale' van co du lieu da doc truoc do; 'loading'/'unavailable' thi chua co gi de hien.
  const hasData = contract.dataStatus === 'ready' || contract.dataStatus === 'stale'
  const roles = useRole(contract.walletAddress, contract.ownerAddress, contract.buyerOrders, contract.sellerOrders, contract.shipperOrders, hasData)
  const [createOpen, setCreateOpen] = useState(false)
  const connected = Boolean(contract.walletAddress)
  const role = roles.activeRole

  const walletChip = (
    <Chip dot={contract.wrongNetwork ? 'warn' : 'ok'}>
      <span className="font-mono text-mono-sm text-on-ink" title={contract.walletAddress}>
        {shortAddress(contract.walletAddress)}
      </span>
    </Chip>
  )

  const withdrawChip = (label: string) => (
    <Chip>
      <span className="font-body text-label-md text-soft-steel">{label}</span>
      <span className="font-mono text-mono-sm text-on-ink tabular-nums">{formatEthOrDash(contract.withdrawable)}</span>
      {contract.withdrawable !== null && contract.withdrawable > 0n ? (
        <button
          type="button"
          disabled={contract.writeBlocked}
          onClick={() => contract.withdraw()}
          className="ml-1 px-1.5 rounded-sm bg-primary text-on-primary font-body text-label-md hover:bg-muted-steel"
        >
          {L('Rút', 'Withdraw')}
        </button>
      ) : null}
    </Chip>
  )

  let right = null
  if (connected) {
    if (role === 'buyer') {
      right = (
        <>
          {withdrawChip(`${term.withdrawable}:`)}
          {walletChip}
          <Button className="!py-1 !px-sm" onClick={() => setCreateOpen(true)} disabled={contract.paused || contract.writeBlocked}>
            + {L('Tạo đơn hàng', 'Create order')}
          </Button>
        </>
      )
    } else if (role === 'seller') {
      right = (
        <>
          <span className="font-body text-body-sm text-soft-steel hidden md:inline">
            {L('Bàn điều phối — Người bán không nhận phí dịch vụ giao hàng', 'Dispatch desk — the Seller does not receive the delivery fee')}
          </span>
          {walletChip}
        </>
      )
    } else if (role === 'shipper') {
      right = (
        <>
          {withdrawChip(`${term.withdrawable}:`)}
          {walletChip}
        </>
      )
    } else {
      right = (
        <>
          <Chip>
            <span className="font-body text-label-md text-soft-steel">{term.platformFee}:</span>
            <span className="font-mono text-mono-sm text-on-ink tabular-nums">{contract.platformFeeRate === null ? '—' : formatPercentBps(contract.platformFeeRate)}</span>
          </Chip>
          <Chip dot={contract.paused ? 'bad' : 'ok'}>
            <span className="font-mono text-mono-sm text-on-ink">
              {contract.paused ? L('Hệ thống tạm dừng', 'System paused') : L('Hệ thống hoạt động', 'System active')}
            </span>
          </Chip>
          {withdrawChip(L('Phí tích lũy:', 'Accrued fees:'))}
          {walletChip}
        </>
      )
    }
  }

  if (!connected) {
    return (
      <>
        <ConnectGate contract={contract} />
        <NoticeToast notice={contract.notice} onClose={contract.dismissNotice} />
      </>
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      <AppHeader roles={roles} right={right} />
      <NetworkBanners contract={contract} />
      {!hasData ? (
        <DataStatePanel contract={contract} />
      ) : role === 'buyer' ? (
        <BuyerWorkspace contract={contract} createOpen={createOpen} setCreateOpen={setCreateOpen} />
      ) : role === 'seller' ? (
        <SellerDispatchDesk contract={contract} />
      ) : role === 'shipper' ? (
        <ShipperMobile contract={contract} />
      ) : (
        <OwnerDisputeWorkstation contract={contract} />
      )}
      <NoticeToast notice={contract.notice} onClose={contract.dismissNotice} />
    </div>
  )
}

export default App
