import { useState } from 'react'
import { activeChain, contractAddress, type DeliveryHook } from '../hooks/useDeliveryContract'
import { L } from '../lib/i18n'
import { Button, Mono } from './ui'

const isLocal = activeChain.id === 31337

/** Nut doc lai hop dong, co phan hoi trong luc cho RPC tra loi. */
export function RetryButton({ contract, size, label }: { contract: DeliveryHook; size?: 'md' | 'lg'; label?: string }) {
  const [retrying, setRetrying] = useState(false)
  const retry = async () => {
    setRetrying(true)
    await contract.refresh()
    setRetrying(false)
  }
  return (
    <Button size={size} variant={size === 'lg' ? 'primary' : 'secondary'} disabled={retrying} onClick={retry}>
      {retrying ? L('Đang đọc lại…', 'Reading…') : (label ?? L('Thử lại', 'Retry'))}
    </Button>
  )
}

/** Huong dan chay node va deploy hop dong tren may (chi dung cho Hardhat Local). */
export function LocalSetupGuide() {
  const steps = [
    [L('Terminal 1 — chạy node và giữ cửa sổ này mở:', 'Terminal 1 — start the node and keep it open:'), 'npx hardhat node'],
    [
      L('Terminal 2 — triển khai hợp đồng lên node vừa chạy:', 'Terminal 2 — deploy the contract to that node:'),
      'npx hardhat ignition deploy ignition/modules/DeliveryContract.js --network localNode --deployment-id local-dev',
    ],
  ]
  return (
    <div className="flex flex-col gap-sm font-body text-body-sm text-left">
      <span className="text-on-surface-muted">
        {L('Chạy cả hai lệnh trong thư mục ', 'Run both commands in the ')}
        <Mono>last-mile-smart-contract</Mono>
        {L('.', ' folder.')}
      </span>
      {steps.map(([label, command]) => (
        <div key={command} className="flex flex-col gap-1">
          <span className="text-on-surface-muted">{label}</span>
          <code className="block px-3 py-2.5 rounded-md bg-ink-navy text-surface-muted font-mono text-mono-sm whitespace-pre-wrap break-words">{command}</code>
        </div>
      ))}
      <span className="text-on-surface-muted">
        {L('Địa chỉ in ra phải là ', 'The printed address must be ')}
        <Mono className="break-all">{contractAddress}</Mono>
        {L('. Nếu khác, khởi động lại node rồi triển khai lại.', '. If it differs, restart the node and deploy again.')}
      </span>
    </div>
  )
}

/** Thay cho khong gian lam viec khi chua co du lieu: khong hien so du hay danh sach rong gia. */
export function DataStatePanel({ contract }: { contract: DeliveryHook }) {
  if (contract.dataStatus === 'loading') {
    return (
      <main className="flex-1 p-md lg:p-lg" aria-busy="true">
        <section role="status" className="mx-auto max-w-[40rem] bg-surface border border-border rounded-md p-xl text-center flex flex-col gap-sm">
          <h1 className="font-body text-title-lg text-on-surface">{L('Đang đọc dữ liệu hợp đồng…', 'Reading contract data…')}</h1>
          <p className="font-body text-body-md text-on-surface-muted">
            {L('Số dư và đơn hàng sẽ hiện khi đọc xong.', 'Balances and orders will appear once loaded.')}
          </p>
        </section>
      </main>
    )
  }
  return (
    <main className="flex-1 p-md lg:p-lg">
      <section role="alert" className="mx-auto max-w-[40rem] bg-surface border border-border rounded-md p-lg flex flex-col gap-md">
        <div className="flex flex-col gap-xs">
          <span className="font-mono text-mono-sm tracking-[0.08em] text-error">{L('HỢP ĐỒNG', 'CONTRACT')}</span>
          <h1 className="font-body text-headline-md text-on-surface">{L('Không đọc được dữ liệu hợp đồng', 'Contract data is unavailable')}</h1>
          <p className="font-body text-body-md text-on-surface-muted">
            {L(
              'Số dư và đơn hàng của bạn hiện chưa xác định được. Điều này không có nghĩa là số dư bằng 0 hoặc bạn không có đơn nào.',
              'Your balance and orders cannot be determined right now. This does not mean your balance is zero or that you have no orders.',
            )}
          </p>
        </div>
        {isLocal ? (
          <LocalSetupGuide />
        ) : (
          <p className="font-body text-body-md text-on-surface-muted">
            {L('Kiểm tra kết nối mạng và RPC Sepolia (VITE_SEPOLIA_RPC_URL).', 'Check your connection and the Sepolia RPC (VITE_SEPOLIA_RPC_URL).')}
          </p>
        )}
        <RetryButton contract={contract} size="lg" label={L('Thử đọc lại hợp đồng', 'Retry reading contract')} />
        {contract.contractError ? (
          <p className="font-body text-body-sm text-on-surface-muted break-words">
            {L('Chi tiết lỗi', 'Error detail')}: <Mono>{contract.contractError}</Mono>
          </p>
        ) : null}
      </section>
    </main>
  )
}
