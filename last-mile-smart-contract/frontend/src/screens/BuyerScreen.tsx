import { formatEther } from 'viem'
import { orderStatusLabels, shortAddress, type DeliveryHook } from '../hooks/useDeliveryContract'

type BuyerScreenProps = {
  contract: DeliveryHook
}

function BuyerScreen({ contract }: BuyerScreenProps) {
  const {
    forms,
    setField,
    loading,
    createOrder,
    confirmDelivery,
    claimTimeout,
    raiseDispute,
    submitEvidence,
    buyerOrders,
  } = contract

  return (
    <section className="content-section role-section">
      <div className="section-heading">
        <span className="section-tag">Buyer Screen</span>
        <h2>Buyer: tao don hang, xac nhan nhan hang, xem lich su</h2>
      </div>

      <div className="role-grid">
        <article className="panel-card">
          <h3>Tao order moi</h3>
          <label className="field">
            <span>Seller address</span>
            <input
              value={forms.createSeller}
              onChange={(event) => setField('createSeller', event.target.value)}
              placeholder="0x..."
            />
          </label>
          <label className="field">
            <span>Metadata URI</span>
            <input
              value={forms.createMetadata}
              onChange={(event) => setField('createMetadata', event.target.value)}
              placeholder="ipfs://..."
            />
          </label>
          <label className="field">
            <span>So ETH gui vao escrow</span>
            <input
              value={forms.createAmount}
              onChange={(event) => setField('createAmount', event.target.value)}
              placeholder="0.1"
            />
          </label>
          <button
            type="button"
            className="primary-button full-width"
            onClick={() => void createOrder()}
            disabled={loading}
          >
            Tao order
          </button>
        </article>

        <article className="panel-card">
          <h3>Xu ly order da giao</h3>
          <label className="field">
            <span>Order ID de xac nhan nhan hang</span>
            <input
              value={forms.buyerConfirmOrderId}
              onChange={(event) => setField('buyerConfirmOrderId', event.target.value)}
              placeholder="1"
            />
          </label>
          <button
            type="button"
            className="secondary-button full-width"
            onClick={() => void confirmDelivery()}
            disabled={loading}
          >
            Xac nhan nhan hang
          </button>

          <label className="field top-gap">
            <span>Order ID de mo tranh chap</span>
            <input
              value={forms.buyerDisputeOrderId}
              onChange={(event) => setField('buyerDisputeOrderId', event.target.value)}
              placeholder="1"
            />
          </label>
          <label className="field">
            <span>Ly do tranh chap</span>
            <input
              value={forms.disputeReason}
              onChange={(event) => setField('disputeReason', event.target.value)}
              placeholder="Nhap ly do"
            />
          </label>
          <button
            type="button"
            className="secondary-button full-width"
            onClick={() => void raiseDispute()}
            disabled={loading}
          >
            Mo tranh chap
          </button>

          <label className="field top-gap">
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
          <button
            type="button"
            className="secondary-button full-width"
            onClick={() => void submitEvidence()}
            disabled={loading}
          >
            Nop bang chung
          </button>

          <label className="field top-gap">
            <span>Order ID da qua 48 gio</span>
            <input
              value={forms.timeoutOrderId}
              onChange={(event) => setField('timeoutOrderId', event.target.value)}
              placeholder="1"
            />
          </label>
          <button
            type="button"
            className="secondary-button full-width"
            onClick={() => void claimTimeout()}
            disabled={loading}
          >
            Claim timeout giao hang
          </button>
        </article>
      </div>

      <div className="table-card">
        <div className="table-head">
          <h3>Lich su order cua Buyer</h3>
          <span>{buyerOrders.length} don</span>
        </div>
        <div className="order-list">
          {buyerOrders.length === 0 ? (
            <p className="empty-state">Khong co order nao cua vi dang ket noi.</p>
          ) : (
            buyerOrders.map((order) => (
              <article className="order-row" key={order.orderId.toString()}>
                <div>
                  <span>Order</span>
                  <strong>#{order.orderId.toString()}</strong>
                </div>
                <div>
                  <span>Trang thai</span>
                  <strong>{orderStatusLabels[order.status]}</strong>
                </div>
                <div>
                  <span>Seller</span>
                  <strong>{shortAddress(order.seller)}</strong>
                </div>
                <div>
                  <span>So tien</span>
                  <strong>{formatEther(order.amount)} ETH</strong>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  )
}

export default BuyerScreen
