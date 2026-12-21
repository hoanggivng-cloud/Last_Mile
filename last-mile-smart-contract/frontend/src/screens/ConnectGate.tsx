import type { ReactNode } from 'react'
import { activeChain, contractAddress, type DeliveryHook } from '../hooks/useDeliveryContract'
import { Button, Mono } from '../components/ui'
import { LangSwitch } from '../components/LangSwitch'
import { cx } from '../lib/cx'
import { L, term } from '../lib/i18n'

const isLocal = activeChain.id === 31337
const rpcUrl = activeChain.rpcUrls.default.http[0]

type Message = { kind: 'wallet' | 'network' | 'contract'; title: string; body: string; detail?: string }

/** Man hinh ket noi: trai la khoi thuong hieu + vong doi ky quy, phai la bieu mau ket noi. */
export function ConnectGate({ contract }: { contract: DeliveryHook }) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-[55fr_45fr] bg-surface">
      <BrandPanel />
      <section className="flex flex-col min-h-0 bg-surface">
        <div className="flex justify-end px-lg pt-lg lg:px-xl">
          <LangSwitch />
        </div>
        <div className="flex-1 flex px-lg py-lg lg:px-xl">
          <div className="m-auto w-full max-w-[440px]">
            <ConnectPanel contract={contract} />
          </div>
        </div>
      </section>
    </div>
  )
}

function BrandPanel() {
  return (
    <section className="bg-ink-navy text-on-ink px-lg py-lg lg:px-16 lg:py-14 flex flex-col gap-lg lg:justify-between">
      <div className="flex items-center gap-3">
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1" y="1" width="30" height="30" rx="4" stroke="#354C66" strokeWidth="1.5" />
          <path d="M7 23 H16 V9 H25" stroke="#8DA8C4" strokeWidth="1.5" />
          <circle cx="7" cy="23" r="2.5" fill="#080F1C" stroke="#8DA8C4" strokeWidth="1.5" />
          <rect x="22" y="6" width="6" height="6" rx="1" fill="#8DA8C4" />
        </svg>
        <span className="text-[19px] leading-6 tracking-[-0.01em]">
          <span className="font-semibold">Delivery</span>
          <span className="text-soft-steel">Escrow</span>
        </span>
      </div>

      <div className="flex flex-col gap-5">
        <h2 className="m-0 text-[30px] leading-[38px] lg:text-[46px] lg:leading-[56px] font-semibold tracking-[-0.02em]">
          {L('Giao hàng minh bạch.', 'Transparent delivery.')}
          <br />
          <span className="text-soft-steel">{L('Thanh toán có bảo đảm.', 'Guaranteed payment.')}</span>
        </h2>
        <p className="m-0 max-w-[540px] text-[16px] leading-[26px] text-[#B8C7D8]">
          {L(
            'DeliveryEscrow giữ phí dịch vụ giao hàng chặng cuối trong hợp đồng thông minh. Tiền chỉ được giải ngân khi Người mua xác nhận, khi hết thời hạn chờ, hoặc theo phán quyết tranh chấp.',
            'DeliveryEscrow holds last-mile delivery service fees in a smart contract. Funds are released only when the Buyer confirms, when a waiting period expires, or by a dispute ruling.',
          )}
        </p>
      </div>

      <figure className="m-0 hidden md:block">
        <LifecycleFigure />
      </figure>

      <div className="hidden lg:flex justify-between gap-md text-[12px] leading-4 text-[#6F8BA8]">
        <span>{L('Nguyên mẫu nghiên cứu · DeliveryContract v1.1', 'Research prototype · DeliveryContract v1.1')}</span>
        <span className="font-mono">
          {activeChain.name} · {activeChain.id}
        </span>
      </div>
    </section>
  )
}

function LifecycleFigure() {
  const nodes = [L('Tạo đơn', 'Created'), L('Phân công', 'Assigned'), L('Nhận việc', 'Accepted'), L('Đã giao', 'Delivered'), L('Hoàn tất', 'Completed')]
  return (
    <svg
      viewBox="0 0 664 300"
      className="block w-full max-w-[664px] h-auto font-body"
      role="img"
      aria-label={L(
        'Vòng đời đơn hàng: tạo đơn, phân công, nhận việc, đã giao, hoàn tất; hủy đơn hoàn ký quỹ ròng; tranh chấp được phán quyết hoặc chia 50/50; ký quỹ khóa trong hợp đồng đến khi quyết toán.',
        'Order lifecycle: created, assigned, accepted, delivered, completed; cancellation refunds net escrow; disputes are ruled on or split 50/50; escrow stays locked in the contract until settlement.',
      )}
    >
      <g stroke="#111C30" strokeWidth="1">
        <path d="M0 0V300M76 0V300M152 0V300M228 0V300M304 0V300M380 0V300M456 0V300M532 0V300M608 0V300" />
        <path d="M0 0H664M0 75H664M0 150H664M0 225H664M0 300H664" />
      </g>
      <g className="font-mono" fontSize="11" fill="#8DA8C4" letterSpacing="0.06em">
        <text x="16" y="28">01</text>
        <text x="168" y="28" textAnchor="middle">02</text>
        <text x="320" y="28" textAnchor="middle">03</text>
        <text x="472" y="28" textAnchor="middle">04</text>
        <text x="624" y="28" textAnchor="end">05</text>
      </g>
      <g fontSize="13" fontWeight="500" fill="#FFFFFF">
        <text x="10" y="50">{nodes[0]}</text>
        <text x="168" y="50" textAnchor="middle">{nodes[1]}</text>
        <text x="320" y="50" textAnchor="middle">{nodes[2]}</text>
        <text x="472" y="50" textAnchor="middle">{nodes[3]}</text>
        <text x="634" y="50" textAnchor="end">{nodes[4]}</text>
      </g>
      <path d="M16 70H624" stroke="#354C66" strokeWidth="1.5" />
      <g className="font-mono" fontSize="10.5" fill="#6F8BA8">
        <text x="244" y="90" textAnchor="middle">≤ 24h</text>
        <text x="396" y="90" textAnchor="middle">{L('≤ 7 ngày', '≤ 7 days')}</text>
        <text x="548" y="90" textAnchor="middle">{L('48h xác nhận', '48h to confirm')}</text>
      </g>
      <g stroke="#354C66" strokeWidth="1.5" fill="none">
        <path d="M16 70V230" />
        <path d="M168 70V230" strokeDasharray="3 4" />
        <path d="M472 70V230" strokeDasharray="3 4" />
        <path d="M624 70V230" />
      </g>
      <g fill="#080F1C" stroke="#8DA8C4" strokeWidth="1.5">
        <circle cx="16" cy="70" r="5" />
        <circle cx="168" cy="70" r="5" />
        <circle cx="320" cy="70" r="5" />
        <circle cx="472" cy="70" r="5" />
        <rect x="164" y="122" width="8" height="8" />
        <path d="M472 162 L478 168 L472 174 L466 168 Z" />
      </g>
      <circle cx="624" cy="70" r="5.5" fill="#8DA8C4" />
      <text x="182" y="130" fontSize="12.5" fontWeight="500" fill="#FFFFFF">{L('Hủy đơn', 'Cancellation')}</text>
      <text x="182" y="147" fontSize="11.5" fill="#8DA8C4">{L('hoàn ký quỹ ròng cho Người mua', 'net escrow refunded to Buyer')}</text>
      <text x="486" y="172" fontSize="12.5" fontWeight="500" fill="#FFFFFF">{L('Tranh chấp', 'Dispute')}</text>
      <text x="486" y="189" fontSize="11.5" fill="#8DA8C4">{L('phán quyết bởi', 'ruled by')}</text>
      <text x="486" y="205" fontSize="11.5" fill="#8DA8C4">{L('Quản trị viên', 'the Owner')}</text>
      <text x="486" y="221" fontSize="11.5" fill="#8DA8C4">{L('quá 72h: chia 50/50', '72h+: 50/50 split')}</text>
      <text x="24" y="124" fontSize="11.5" fill="#8DA8C4">{L('nạp phí', 'fee deposit')}</text>
      <text x="616" y="124" fontSize="11.5" fill="#8DA8C4" textAnchor="end">{L('giải ngân cho', 'released to')}</text>
      <text x="616" y="140" fontSize="11.5" fill="#8DA8C4" textAnchor="end">{term.shipper}</text>
      <rect x="0.75" y="230.75" width="662.5" height="46.5" rx="4" fill="#101B2D" stroke="#354C66" strokeWidth="1.5" />
      <text x="16" y="259" className="font-mono" fontSize="11" letterSpacing="0.08em" fill="#8DA8C4">
        {L('KÝ QUỸ', 'ESCROW')}
      </text>
      <text x="96" y="259" fontSize="12.5" fill="#D8E0EA">
        {L('Phí dịch vụ giao hàng khóa trong hợp đồng · phí nền tảng chốt khi tạo đơn', 'Delivery service fee locked in the contract · platform fee fixed at creation')}
      </text>
    </svg>
  )
}

function StatusDot({ tone, children }: { tone: 'ok' | 'muted' | 'info' | 'warn' | 'bad'; children: string }) {
  const cls = { ok: 'text-success', muted: 'text-on-surface-muted', info: 'text-info', warn: 'text-warning', bad: 'text-error' }[tone]
  return (
    <span className={cx('inline-flex items-center gap-1.5 font-medium text-right', cls)}>
      <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
      {children}
    </span>
  )
}

function ConnectPanel({ contract }: { contract: DeliveryHook }) {
  const connecting = contract.busyAction === 'connect'
  const err = contract.connectError
  const noWallet = !contract.hasWallet
  const contractDown = contract.contractReachable === false

  const messages: Message[] = []
  if (noWallet) {
    messages.push({
      kind: 'wallet',
      title: L('Trình duyệt chưa có MetaMask', 'MetaMask is not installed in this browser'),
      body: L('Cài tiện ích MetaMask, tạo hoặc nhập tài khoản, rồi tải lại trang này.', 'Install the MetaMask extension, create or import an account, then reload this page.'),
    })
  } else if (err?.kind === 'rejected') {
    messages.push({
      kind: 'wallet',
      title: L('Yêu cầu kết nối đã bị từ chối', 'Connection request was rejected'),
      body: L(
        'Bạn đã từ chối trong MetaMask nên chưa có quyền truy cập nào được cấp. Có thể thử lại bất cứ lúc nào.',
        'You declined in MetaMask, so no access has been granted. You can try again at any time.',
      ),
    })
  } else if (err?.kind === 'other') {
    messages.push({
      kind: 'wallet',
      title: L('Không kết nối được ví', 'Could not connect the wallet'),
      body: L('MetaMask trả về lỗi. Mở MetaMask, kiểm tra ví đã mở khóa rồi thử lại.', 'MetaMask returned an error. Open MetaMask, make sure it is unlocked, then try again.'),
      detail: err.detail,
    })
  }
  if (contract.wrongNetwork) {
    messages.push({
      kind: 'network',
      title: L(`Ví đang ở mạng ${contract.walletNetworkName}`, `Wallet is on ${contract.walletNetworkName}`),
      body: L(
        `Ứng dụng đang cấu hình cho ${activeChain.name} (${activeChain.id}). Hãy chuyển mạng trước khi gửi giao dịch.`,
        `This app is configured for ${activeChain.name} (${activeChain.id}). Switch networks before sending transactions.`,
      ),
    })
  }
  if (contractDown) {
    messages.push({
      kind: 'contract',
      title: L('Không đọc được hợp đồng DeliveryEscrow', 'Cannot read the DeliveryEscrow contract'),
      body: isLocal
        ? L(
            'Ví của bạn không gặp sự cố. Node Hardhat Local chưa chạy hoặc hợp đồng chưa được deploy tại địa chỉ cấu hình.',
            'Your wallet is fine. The Hardhat Local node is not running or the contract is not deployed at the configured address.',
          )
        : L('Ví của bạn không gặp sự cố. Không gọi được RPC tới hợp đồng — kiểm tra VITE_SEPOLIA_RPC_URL.', 'Your wallet is fine. The RPC call to the contract failed — check VITE_SEPOLIA_RPC_URL.'),
    })
  }

  const status: { tone: 'ok' | 'muted' | 'info' | 'warn' | 'bad'; label: string } = connecting
    ? { tone: 'info', label: L('Đang kết nối', 'Connecting') }
    : contractDown
      ? { tone: 'bad', label: L('Hợp đồng không phản hồi', 'Contract not responding') }
      : contract.wrongNetwork
        ? { tone: 'warn', label: L('Sai mạng', 'Wrong network') }
        : { tone: 'muted', label: L('Chưa kết nối', 'Not connected') }

  const kindLabel = { wallet: L('VÍ', 'WALLET'), network: L('MẠNG', 'NETWORK'), contract: L('HỢP ĐỒNG', 'CONTRACT') }
  const hasBlocking = contract.wrongNetwork || contractDown

  const roles = [
    [term.buyer, L('Mọi ví đã kết nối', 'Any connected wallet')],
    [term.seller, L('Ví được ghi là Người bán trong đơn', 'Wallet recorded as seller on an order')],
    [term.shipper, L('Ví được phân công giao đơn', 'Wallet assigned to deliver an order')],
    [term.owner, L('Ví là owner của hợp đồng', 'The contract owner wallet')],
  ]
  const steps = [
    L('Mở MetaMask và chọn tài khoản muốn dùng.', 'Open MetaMask and choose the account to use.'),
    L(`Bảo đảm ví đang ở mạng ${activeChain.name} (${activeChain.id}).`, `Make sure the wallet is on ${activeChain.name} (${activeChain.id}).`),
    L('Bấm Kết nối và xác nhận trong cửa sổ MetaMask.', 'Click Connect and approve in the MetaMask window.'),
  ]

  return (
    <div className="flex flex-col gap-lg font-body text-on-surface">
      <div className="flex flex-col gap-sm">
        <span className="font-mono text-mono-sm tracking-[0.08em] text-muted-steel">{L('TRUY CẬP BẰNG VÍ', 'WALLET ACCESS')}</span>
        <h1 className="m-0 text-[30px] leading-[38px] font-semibold tracking-[-0.015em]">{L('Kết nối tài khoản', 'Connect your account')}</h1>
        <p className="m-0 text-[15px] leading-6 text-on-surface-muted">
          {L(
            'Dùng ví MetaMask để vào DeliveryEscrow. Địa chỉ ví là danh tính của bạn trên hợp đồng: không cần email hay mật khẩu.',
            'Use your MetaMask wallet to enter DeliveryEscrow. Your wallet address is your identity on the contract: no email or password required.',
          )}
        </p>
      </div>

      <div className="flex items-center gap-md p-md border border-border rounded-md bg-surface">
        <div aria-hidden="true" className="w-10 h-10 rounded-md bg-background border border-border flex items-center justify-center shrink-0">
          <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="#20334B" strokeWidth="1.5">
            <rect x="2.75" y="5.75" width="16.5" height="12.5" rx="1.5" />
            <path d="M5 5.75 14.5 2.75v3" />
            <path d="M19.25 10h-4.5a2 2 0 0 0 0 4h4.5" />
            <circle cx="15" cy="12" r="0.5" fill="#20334B" />
          </svg>
        </div>
        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <span className="text-[15px] leading-[22px] font-semibold">MetaMask</span>
          <span className="text-[13px] leading-[18px] text-on-surface-muted">{L('Ví trình duyệt · chuẩn EIP-1193', 'Browser wallet · EIP-1193')}</span>
        </div>
        <span className="text-[12px] leading-4">
          <StatusDot tone={noWallet ? 'warn' : 'ok'}>{noWallet ? L('Chưa cài đặt', 'Not installed') : L('Đã phát hiện', 'Detected')}</StatusDot>
        </span>
      </div>

      {messages.map((m) => (
        <div
          key={m.kind}
          role="alert"
          className={cx(
            'flex flex-col gap-1.5 px-md py-3.5 rounded-md border',
            m.kind === 'contract' ? 'bg-error-container border-[#F1C8C8] text-on-error-container' : 'bg-warning-container border-[#F3DEB0] text-on-warning-container',
          )}
        >
          <span className="font-mono text-[11px] leading-[14px] tracking-[0.08em] font-medium">{kindLabel[m.kind]}</span>
          <span className="text-[14px] leading-[21px] font-semibold">{m.title}</span>
          <span className="text-[13px] leading-5">{m.body}</span>
          {m.detail ? <span className="font-mono text-mono-sm break-words opacity-80">{m.detail}</span> : null}
        </div>
      ))}

      <div className="flex flex-col gap-2.5">
        {contract.wrongNetwork ? (
          <Button size="lg" onClick={() => contract.switchNetwork()}>
            {L(`Chuyển sang mạng ${activeChain.name}`, `Switch to ${activeChain.name}`)}
          </Button>
        ) : null}
        {contractDown ? (
          <Button size="lg" onClick={() => contract.refresh()}>
            {L('Thử đọc lại hợp đồng', 'Retry reading contract')}
          </Button>
        ) : null}
        {noWallet ? (
          <>
            <Button size="lg" variant="secondary" onClick={() => window.location.reload()}>
              {L('Tải lại trang', 'Reload page')}
            </Button>
            <a href="https://metamask.io/download/" target="_blank" rel="noopener noreferrer" className="text-[14px] leading-5 text-center py-1 text-primary underline hover:text-ink-navy">
              {L('Cài đặt tiện ích MetaMask ↗', 'Install the MetaMask extension ↗')}
            </a>
          </>
        ) : (
          <Button size="lg" variant={hasBlocking ? 'secondary' : 'primary'} disabled={connecting} onClick={() => contract.connectWallet()}>
            {connecting
              ? L('Đang chờ xác nhận trong MetaMask…', 'Waiting for confirmation in MetaMask…')
              : err?.kind === 'rejected'
                ? L('Thử kết nối lại', 'Try connecting again')
                : L('Kết nối MetaMask', 'Connect MetaMask')}
          </Button>
        )}
        <div className="flex items-center justify-between gap-3 pt-1 text-[13px] leading-[18px]">
          <span className="text-on-surface-muted">{L('Trạng thái', 'Status')}</span>
          <span role="status" aria-live="polite">
            <StatusDot tone={status.tone}>{status.label}</StatusDot>
          </span>
        </div>
      </div>

      <div className="h-px bg-border" />

      <div className="flex flex-col gap-3">
        <span className="text-[13px] leading-[18px] font-semibold">{L('Vai trò được xác định từ dữ liệu trên hợp đồng', 'Roles are derived from on-chain data')}</span>
        <div className="grid grid-cols-2 gap-x-5 gap-y-3">
          {roles.map(([name, desc]) => (
            <div key={name} className="flex flex-col gap-0.5">
              <span className="text-[13px] leading-[18px] font-medium">{name}</span>
              <span className="text-[12px] leading-[17px] text-on-surface-muted">{desc}</span>
            </div>
          ))}
        </div>
      </div>

      <ol className="m-0 p-0 list-none flex flex-col gap-sm text-[13px] leading-[19px] text-on-surface-muted">
        {steps.map((text, i) => (
          <li key={i} className="flex gap-3">
            <span className="font-mono text-[#6F8BA8]">0{i + 1}</span>
            <span>{text}</span>
          </li>
        ))}
      </ol>

      <details open={contractDown} className="group border border-border rounded-md bg-background">
        <summary className="flex justify-between items-center px-md py-3 text-[13px] leading-[18px] font-medium text-primary cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          {L('Thông tin kỹ thuật', 'Technical details')}
          <span aria-hidden="true" className="font-mono text-on-surface-muted">
            ±
          </span>
        </summary>
        <div className="px-md pb-md flex flex-col gap-sm text-[12px] leading-[17px]">
          <TechRow label={L('Mạng cấu hình', 'Configured network')}>
            {activeChain.name} · {activeChain.id}
          </TechRow>
          <TechRow label={L('Mạng của ví', 'Wallet network')}>{noWallet ? L('Không có ví', 'No wallet') : contract.walletNetworkName}</TechRow>
          <TechRow label={L('Hợp đồng', 'Contract')}>{contractAddress}</TechRow>
          <TechRow label="RPC">{rpcUrl}</TechRow>
          {contractDown ? (
            <div className="flex flex-col gap-1.5 pt-1">
              {isLocal ? (
                <>
                  <span className="text-on-surface-muted">
                    {L('Khởi động node và deploy hợp đồng (thư mục last-mile-smart-contract):', 'Start the node and deploy the contract (in last-mile-smart-contract):')}
                  </span>
                  <code className="block px-3 py-2.5 rounded-md bg-ink-navy text-surface-muted font-mono text-mono-sm whitespace-pre-wrap">
                    {'npx hardhat node\nnpx hardhat console --network localNode'}
                  </code>
                </>
              ) : null}
              {contract.contractError ? (
                <span className="text-on-surface-muted break-words">
                  {L('Chi tiết lỗi', 'Error detail')}: <Mono>{contract.contractError}</Mono>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </details>
    </div>
  )
}

function TechRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-on-surface-muted shrink-0">{label}</span>
      <span className="font-mono text-right break-all">{children}</span>
    </div>
  )
}

/** Bang canh bao sau khi da ket noi (truoc khi ket noi, cac loi nay hien ngay trong bang ket noi). */
export function NetworkBanners({ contract }: { contract: DeliveryHook }) {
  return (
    <>
      {contract.contractReachable === false ? (
        <div role="alert" className="px-md py-sm bg-error-container text-on-error-container border-b border-border font-body text-body-md flex flex-wrap items-center justify-between gap-sm">
          <span>
            <strong className="font-mono text-mono-sm tracking-[0.08em] mr-2">{L('HỢP ĐỒNG', 'CONTRACT')}</strong>
            {L(`Không đọc được hợp đồng tại `, `Cannot read the contract at `)}
            <Mono>{contractAddress}</Mono> {L(`trên ${activeChain.name}.`, `on ${activeChain.name}.`)}{' '}
            {isLocal
              ? L('Hãy chạy “npx hardhat node” và deploy hợp đồng.', 'Run “npx hardhat node” and deploy the contract.')
              : L('Kiểm tra RPC Sepolia (VITE_SEPOLIA_RPC_URL).', 'Check the Sepolia RPC (VITE_SEPOLIA_RPC_URL).')}
          </span>
          <Button variant="secondary" onClick={() => contract.refresh()}>
            {L('Thử lại', 'Retry')}
          </Button>
        </div>
      ) : null}
      {contract.wrongNetwork ? (
        <div role="alert" className="px-md py-sm bg-warning-container text-on-warning-container border-b border-border font-body text-body-md flex flex-wrap items-center justify-between gap-sm">
          <span>
            <strong className="font-mono text-mono-sm tracking-[0.08em] mr-2">{L('MẠNG', 'NETWORK')}</strong>
            {L(
              `Ví đang ở ${contract.walletNetworkName}. Giao dịch cần mạng ${activeChain.name} (${activeChain.id}).`,
              `Wallet is on ${contract.walletNetworkName}. Transactions need ${activeChain.name} (${activeChain.id}).`,
            )}
          </span>
          <Button variant="secondary" onClick={() => contract.switchNetwork()}>
            {L('Chuyển mạng', 'Switch network')}
          </Button>
        </div>
      ) : null}
      {contract.paused ? (
        <div className="px-md py-sm bg-warning-container text-on-warning-container border-b border-border font-body text-body-md">
          {L(
            'Hợp đồng đang tạm dừng: không thể tạo đơn hoặc phân công Người giao hàng. Các thao tác còn lại vẫn hoạt động.',
            'The contract is paused: new orders and Shipper assignment are unavailable. All other actions still work.',
          )}
        </div>
      ) : null}
    </>
  )
}
