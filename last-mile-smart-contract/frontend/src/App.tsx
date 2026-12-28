import { useState } from 'react'
import { AppHeader, Chip } from './components/AppHeader'
import { DataStatePanel } from './components/DataState'
import { NoticeToast } from './components/ui'
import { useDeliveryContract } from './hooks/useDeliveryContract'
import { useRole } from './hooks/useRole'
import { shortAddress } from './lib/format'
import { BuyerWorkspace } from './screens/BuyerWorkspace'
import { ConnectGate, NetworkBanners } from './screens/ConnectGate'
import { OwnerDisputeWorkstation } from './screens/OwnerDisputeWorkstation'
import { SellerDispatchDesk } from './screens/SellerDispatchDesk'
import { ShipperMobile } from './screens/ShipperMobile'
import { useLang } from './lib/i18n'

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

  if (!connected) {
    return (
      <>
        <ConnectGate contract={contract} />
        <NoticeToast notice={contract.notice} onClose={contract.dismissNotice} />
      </>
    )
  }

  return (
    <div className="min-h-dvh md:h-dvh md:overflow-hidden flex flex-col bg-background text-on-background">
      <AppHeader roles={roles} right={walletChip} />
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
