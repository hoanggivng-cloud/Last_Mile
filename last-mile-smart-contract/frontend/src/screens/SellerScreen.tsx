import { formatEther } from 'viem'
import { orderStatusLabels, shortAddress, type DeliveryHook } from '../hooks/useDeliveryContract'

type SellerScreenProps = {
  contract: DeliveryHook
}

function SellerScreen({ contract }: SellerScreenProps) {
  const { forms, setField, loading, assignShipper, sellerOrders } = contract

  return (
    <section className="content-section role-section">
      <div className="section-heading">
        <span className="section-tag">Seller Screen</span>
        <h2>Seller: xem don can xu ly va gan shipper</h2>
      </div>

      <div className="role-grid">
        <article className="panel-card">
          <h3>Don hang cua Seller</h3>
          <div className="order-list compact-list">
            {sellerOrders.length === 0 ? (
              <p className="empty-state">Khong co order nao gan voi seller hien tai.</p>
            ) : (
              sellerOrders.map((order) => (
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
          <h3>Gan shipper</h3>
          <label className="field">
            <span>Order ID</span>
            <input
              value={forms.sellerAssignOrderId}
              onChange={(event) => setField('sellerAssignOrderId', event.target.value)}
              placeholder="1"
            />
          </label>
          <label className="field">
            <span>Shipper address</span>
            <input
              value={forms.sellerShipperAddress}
              onChange={(event) => setField('sellerShipperAddress', event.target.value)}
              placeholder="0x..."
            />
          </label>
          <button
            type="button"
            className="primary-button full-width"
            onClick={() => void assignShipper()}
            disabled={loading}
          >
            Gan shipper
          </button>
        </article>
      </div>
    </section>
  )
}

export default SellerScreen
