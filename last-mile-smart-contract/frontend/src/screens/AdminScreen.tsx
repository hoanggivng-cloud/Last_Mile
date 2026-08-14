import { formatEther } from 'viem'
import {
  formatDate,
  orderStatusLabels,
  shortAddress,
  type DeliveryHook,
} from '../hooks/useDeliveryContract'

type AdminScreenProps = {
  contract: DeliveryHook
}

function AdminScreen({ contract }: AdminScreenProps) {
  const {
    forms,
    setField,
    loading,
    lookupOrder,
    resolveDispute,
    claimDisputeTimeout,
    withdraw,
    allOrders,
    disputedOrders,
    selectedOrder,
  } = contract

  return (
    <section className="content-section role-section">
      <div className="section-heading">
        <span className="section-tag">Admin Screen</span>
        <h2>Admin: xem tat ca don hang, giai quyet tranh chap</h2>
      </div>

      <div className="role-grid">
        <article className="panel-card">
          <h3>Tra cuu order</h3>
          <div className="lookup-row">
            <label className="field">
              <span>Order ID can xem chi tiet</span>
              <input
                value={forms.adminLookupOrderId}
                onChange={(event) => setField('adminLookupOrderId', event.target.value)}
                placeholder="1"
              />
            </label>
            <button
              type="button"
              className="secondary-button fixed-button"
              onClick={() => void lookupOrder()}
              disabled={loading}
            >
              Tai order
            </button>
          </div>
        </article>

        <article className="panel-card">
          <h3>Giai quyet tranh chap</h3>
          <label className="field">
            <span>Order ID tranh chap</span>
            <input
              value={forms.adminResolveOrderId}
              onChange={(event) => setField('adminResolveOrderId', event.target.value)}
              placeholder="1"
            />
          </label>
          <div className="button-stack vertical">
            <button
              type="button"
              className="secondary-button full-width"
              onClick={() => void resolveDispute(true)}
              disabled={loading}
            >
              Hoan tien cho Buyer
            </button>
            <button
              type="button"
              className="primary-button full-width"
              onClick={() => void resolveDispute(false)}
              disabled={loading}
            >
              Giai ngan cho Shipper
            </button>
            <button
              type="button"
              className="secondary-button full-width"
              onClick={() => void withdraw()}
              disabled={loading}
            >
              Withdraw pending balance
            </button>
          </div>
        </article>

        <article className="panel-card">
          <h3>Dispute timeout</h3>
          <label className="field">
            <span>Order ID da qua 72 gio dispute</span>
            <input
              value={forms.disputeTimeoutOrderId}
              onChange={(event) => setField('disputeTimeoutOrderId', event.target.value)}
              placeholder="1"
            />
          </label>
          <button
            type="button"
            className="secondary-button full-width"
            onClick={() => void claimDisputeTimeout()}
            disabled={loading}
          >
            Claim dispute timeout
          </button>
        </article>
      </div>

      <div className="admin-grid">
        <article className="table-card">
          <div className="table-head">
            <h3>Tat ca order</h3>
            <span>{allOrders.length} don</span>
          </div>
          <div className="order-list">
            {allOrders.length === 0 ? (
              <p className="empty-state">Chua co order nao trong contract.</p>
            ) : (
              allOrders.map((order) => (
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
                    <span>Shipper</span>
                    <strong>{shortAddress(order.shipper)}</strong>
                  </div>
                  <div>
                    <span>Trang thai</span>
                    <strong>{orderStatusLabels[order.status]}</strong>
                  </div>
                </article>
              ))
            )}
          </div>
        </article>

        <article className="table-card">
          <div className="table-head">
            <h3>Danh sach tranh chap</h3>
            <span>{disputedOrders.length} don</span>
          </div>
          <div className="order-list">
            {disputedOrders.length === 0 ? (
              <p className="empty-state">Khong co order nao dang tranh chap.</p>
            ) : (
              disputedOrders.map((order) => (
                <article className="order-row" key={order.orderId.toString()}>
                  <div>
                    <span>Order</span>
                    <strong>#{order.orderId.toString()}</strong>
                  </div>
                  <div>
                    <span>Buyer</span>
                    <strong>{shortAddress(order.buyer)}</strong>
                  </div>
                  <div className="wide-cell">
                    <span>Ly do</span>
                    <strong>{order.disputeReason || '-'}</strong>
                  </div>
                </article>
              ))
            )}
          </div>
        </article>
      </div>

      {selectedOrder ? (
        <div className="table-card top-gap">
          <div className="table-head">
            <h3>Chi tiet order dang chon</h3>
            <span>#{selectedOrder.orderId.toString()}</span>
          </div>
          <div className="detail-grid">
            <div>
              <span>Trang thai</span>
              <strong>{orderStatusLabels[selectedOrder.status]}</strong>
            </div>
            <div>
              <span>So tien</span>
              <strong>{formatEther(selectedOrder.amount)} ETH</strong>
            </div>
            <div>
              <span>Buyer</span>
              <strong>{shortAddress(selectedOrder.buyer)}</strong>
            </div>
            <div>
              <span>Seller</span>
              <strong>{shortAddress(selectedOrder.seller)}</strong>
            </div>
            <div>
              <span>Shipper</span>
              <strong>{shortAddress(selectedOrder.shipper)}</strong>
            </div>
            <div>
              <span>Proof</span>
              <strong>{selectedOrder.proofHash || '-'}</strong>
            </div>
            <div>
              <span>Created</span>
              <strong>{formatDate(selectedOrder.createdAt)}</strong>
            </div>
            <div>
              <span>Delivered</span>
              <strong>{formatDate(selectedOrder.deliveredAt)}</strong>
            </div>
            <div className="full-span">
              <span>Metadata</span>
              <strong>{selectedOrder.metadataURI || '-'}</strong>
            </div>
            <div className="full-span">
              <span>Dispute reason</span>
              <strong>{selectedOrder.disputeReason || '-'}</strong>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}

export default AdminScreen
