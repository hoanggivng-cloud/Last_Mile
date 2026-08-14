import { formatEther } from 'viem'
import { orderStatusLabels, shortAddress, type DeliveryHook } from '../hooks/useDeliveryContract'

type ShipperScreenProps = {
  contract: DeliveryHook
}

function ShipperScreen({ contract }: ShipperScreenProps) {
  const {
    forms,
    setField,
    loading,
    acceptAssignment,
    markDelivered,
    submitEvidence,
    withdraw,
    shipperOrders,
  } = contract

  return (
    <section className="content-section role-section">
      <div className="section-heading">
        <span className="section-tag">Shipper Screen</span>
        <h2>Shipper: xem don duoc phan cong, cap nhat trang thai giao hang</h2>
      </div>

      <div className="role-grid">
        <article className="panel-card">
          <h3>Danh sach don duoc phan cong</h3>
          <div className="order-list compact-list">
            {shipperOrders.length === 0 ? (
              <p className="empty-state">Khong co order nao duoc phan cong cho vi nay.</p>
            ) : (
              shipperOrders.map((order) => (
                <article className="order-row" key={order.orderId.toString()}>
                  <div>
                    <span>Order</span>
                    <strong>#{order.orderId.toString()}</strong>
                  </div>
                  <div>
                    <span>Buyer</span>
                    <strong>{shortAddress(order.buyer)}</strong>
                  </div>
                  <div>
                    <span>Trang thai</span>
                    <strong>{orderStatusLabels[order.status]}</strong>
                  </div>
                  <div>
                    <span>Tien giao</span>
                    <strong>{formatEther(order.amount)} ETH</strong>
                  </div>
                </article>
              ))
            )}
          </div>
        </article>

        <article className="panel-card">
          <h3>Cap nhat giao hang</h3>
          <label className="field">
            <span>Order ID</span>
            <input
              value={forms.shipperOrderId}
              onChange={(event) => setField('shipperOrderId', event.target.value)}
              placeholder="1"
            />
          </label>
          <label className="field">
            <span>Proof hash</span>
            <input
              value={forms.proofHash}
              onChange={(event) => setField('proofHash', event.target.value)}
              placeholder="ipfs://proof"
            />
          </label>
          <label className="field">
            <span>Order ID nop bang chung</span>
            <input
              value={forms.evidenceOrderId}
              onChange={(event) => setField('evidenceOrderId', event.target.value)}
              placeholder="1"
            />
          </label>
          <label className="field">
            <span>Evidence hash</span>
            <input
              value={forms.evidenceHash}
              onChange={(event) => setField('evidenceHash', event.target.value)}
              placeholder="ipfs://evidence"
            />
          </label>
          <div className="button-stack vertical">
            <button
              type="button"
              className="secondary-button full-width"
              onClick={() => void acceptAssignment()}
              disabled={loading}
            >
              Nhan don
            </button>
            <button
              type="button"
              className="primary-button full-width"
              onClick={() => void markDelivered()}
              disabled={loading}
            >
              Cap nhat da giao
            </button>
            <button
              type="button"
              className="secondary-button full-width"
              onClick={() => void submitEvidence()}
              disabled={loading}
            >
              Nop bang chung dispute
            </button>
            <button
              type="button"
              className="secondary-button full-width"
              onClick={() => void withdraw()}
              disabled={loading}
            >
              Rut tien
            </button>
          </div>
        </article>
      </div>
    </section>
  )
}

export default ShipperScreen
