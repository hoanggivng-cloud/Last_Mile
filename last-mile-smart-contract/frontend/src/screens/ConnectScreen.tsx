import heroImg from '../assets/hero.png'
import { contractAddress, shortAddress, type DeliveryHook } from '../hooks/useDeliveryContract'
import type { RoleState } from '../hooks/useRole'

type ConnectScreenProps = {
  contract: DeliveryHook
  role: RoleState
}

function ConnectScreen({ contract, role }: ConnectScreenProps) {
  const {
    walletAddress,
    networkName,
    statusMessage,
    totalOrders,
    platformFeeRate,
    withdrawableAmount,
    loading,
    connectWallet,
    refreshContractState,
  } = contract

  return (
    <section className="hero-section">
      <div className="hero-copy">
        <span className="eyebrow">4.2 + 4.3 Frontend</span>
        <h1>4 giao dien rieng theo role va MetaMask</h1>
        <p className="hero-text">
          `App.tsx` chi dieu huong. Quyen va contract calls duoc tach ra hook va screen
          rieng cho Buyer, Seller, Shipper, Admin.
        </p>

        <div className="hero-actions">
          <button
            type="button"
            className="primary-button"
            onClick={() => void connectWallet()}
            disabled={loading}
          >
            {walletAddress ? 'Ket noi lai MetaMask' : 'Ket noi MetaMask'}
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => void refreshContractState(walletAddress)}
            disabled={loading}
          >
            Lam moi du lieu
          </button>
        </div>

        <div className="stats-grid">
          <article className="stat-card">
            <strong>{totalOrders}</strong>
            <span>Tong so order trong contract</span>
          </article>
          <article className="stat-card">
            <strong>{platformFeeRate} bp</strong>
            <span>Ty le phi nen tang</span>
          </article>
          <article className="stat-card">
            <strong>{withdrawableAmount} ETH</strong>
            <span>So du co the withdraw cua vi dang ket noi</span>
          </article>
        </div>
      </div>

      <div className="hero-visual">
        <div className="hero-frame">
          <img src={heroImg} alt="Last mile delivery illustration" />
        </div>

        <div className="wallet-panel">
          <div className="wallet-row">
            <span>Network</span>
            <strong>{networkName}</strong>
          </div>
          <div className="wallet-row">
            <span>Vi hien tai</span>
            <strong>{walletAddress ? shortAddress(walletAddress) : 'Chua ket noi'}</strong>
          </div>
          <div className="wallet-row">
            <span>Contract</span>
            <strong>{shortAddress(contractAddress)}</strong>
          </div>
          <div className="wallet-row">
            <span>Role</span>
            <strong>
              {role.isAdmin
                ? 'Admin'
                : role.canAccessSeller
                  ? 'Seller'
                  : role.canAccessShipper
                    ? 'Buyer / Shipper'
                    : role.canAccessBuyer
                      ? 'Buyer'
                      : 'Guest'}
            </strong>
          </div>
          <p className="status-banner">{statusMessage}</p>
        </div>
      </div>
    </section>
  )
}

export default ConnectScreen
