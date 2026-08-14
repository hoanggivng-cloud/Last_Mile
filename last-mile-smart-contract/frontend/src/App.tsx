import './App.css'
import ConnectScreen from './screens/ConnectScreen'
import BuyerScreen from './screens/BuyerScreen'
import SellerScreen from './screens/SellerScreen'
import ShipperScreen from './screens/ShipperScreen'
import AdminScreen from './screens/AdminScreen'
import { useDeliveryContract } from './hooks/useDeliveryContract'
import { useRole } from './hooks/useRole'

function App() {
  const contract = useDeliveryContract()
  const role = useRole(
    contract.walletAddress,
    contract.ownerAddress,
    contract.buyerOrders,
    contract.sellerOrders,
    contract.shipperOrders,
  )

  return (
    <main className="page-shell">
      <ConnectScreen contract={contract} role={role} />

      <section className="content-section access-section">
        <div className="section-heading">
          <span className="section-tag">Role Access</span>
          <h2>Phan quyen giao dien theo role</h2>
        </div>

        <div className="access-grid">
          <article className="access-card">
            <strong>Buyer</strong>
            <span>{role.canAccessBuyer ? 'Co quyen truy cap' : 'Chua ket noi vi'}</span>
          </article>
          <article className="access-card">
            <strong>Seller</strong>
            <span>
              {role.canAccessSeller
                ? `Co ${role.sellerOrderCount} don can xu ly`
                : 'Khong co don nao gan voi seller nay'}
            </span>
          </article>
          <article className="access-card">
            <strong>Shipper</strong>
            <span>
              {role.canAccessShipper
                ? `Co ${role.shipperOrderCount} don duoc phan cong`
                : 'Khong co don duoc phan cong cho vi nay'}
            </span>
          </article>
          <article className="access-card">
            <strong>Admin</strong>
            <span>{role.canAccessAdmin ? 'Vi nay la owner cua contract' : 'Khong phai owner'}</span>
          </article>
        </div>
      </section>

      {role.canAccessBuyer ? <BuyerScreen contract={contract} /> : null}
      {role.canAccessSeller ? <SellerScreen contract={contract} /> : null}
      {role.canAccessShipper ? <ShipperScreen contract={contract} /> : null}
      {role.canAccessAdmin ? <AdminScreen contract={contract} /> : null}
    </main>
  )
}

export default App
