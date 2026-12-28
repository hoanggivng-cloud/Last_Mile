import { useState } from 'react'
import type { DeliveryHook, OrderDetails } from './useDeliveryContract'
import type { OrderAction } from '../lib/orderModel'
import { Button, Dialog, TextField } from '../components/ui'
import { L, term } from '../lib/i18n'

function runOrderAction(contract: DeliveryHook, order: OrderDetails, action: OrderAction, input: string) {
  const id = order.orderId
  switch (action.kind) {
    case 'cancel':
      return contract.cancelOrder(id)
    case 'accept':
      return contract.acceptAssignment(id)
    case 'deliver':
      return contract.markDelivered(id, input)
    case 'confirm':
      return contract.confirmDelivery(id)
    case 'dispute':
      return contract.raiseDispute(id, input)
    case 'claimTimeout':
      return contract.claimTimeout(id)
    case 'evidence':
      return contract.submitEvidence(id, input)
    case 'disputeTimeout':
      return contract.claimDisputeTimeout(id)
  }
}

export function useOrderActionDialog(contract: DeliveryHook) {
  const [pending, setPending] = useState<{ order: OrderDetails; action: OrderAction } | null>(null)
  const [input, setInput] = useState('')
  const [touched, setTouched] = useState(false)

  const open = (order: OrderDetails, action: OrderAction) => {
    setPending({ order, action })
    setInput(action.input?.defaultValue ?? '')
    setTouched(false)
  }
  const close = () => setPending(null)
  const needsInput = Boolean(pending?.action.input)
  const inputError = needsInput && touched && !input.trim() ? L('Không được để trống.', 'This field is required.') : undefined
  const busy = contract.busyAction !== null

  const submit = async () => {
    if (!pending) return
    if (needsInput && !input.trim()) {
      setTouched(true)
      return
    }
    const ok = await runOrderAction(contract, pending.order, pending.action, input.trim())
    if (ok) close()
  }

  const dialog = (
    <Dialog
      open={pending !== null}
      title={pending ? pending.action.label : ''}
      onClose={close}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            {L('Quay lại', 'Back')}
          </Button>
          <Button variant={pending?.action.variant === 'destructive' ? 'destructive' : 'primary'} disabled={contract.writeBlocked} onClick={submit}>
            {busy ? term.sending : L('Ký và gửi giao dịch', 'Sign and send transaction')}
          </Button>
        </>
      }
    >
      {pending ? (
        <>
          <p className="font-body text-body-md text-on-surface">{pending.action.confirm}</p>
          {pending.action.input ? (
            <TextField
              autoFocus
              label={pending.action.input.label}
              placeholder={pending.action.input.placeholder}
              multiline={pending.action.input.multiline}
              mono={!pending.action.input.multiline}
              value={input}
              onChange={(v) => {
                setInput(v)
                setTouched(true)
              }}
              error={inputError}
            />
          ) : null}
        </>
      ) : null}
    </Dialog>
  )

  return { open, dialog }
}

