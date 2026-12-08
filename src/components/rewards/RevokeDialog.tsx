import * as React from 'react'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { noticeFromError } from '@/components/common/NoticeBanner'
import { LabelledInput } from '@/components/form/LabelledInput'
import { useRevokeMemberRewardMutation, type MemberReward } from '@/api/rewards'
import { REVOKE_SENTENCE } from '@/lib/rewards'

/** Takes a New or Claimed reward back from a member, with a reason. Mount it only when open. */
function RevokeDialog({ target, onClose }: { target: MemberReward; onClose: () => void }) {
  const revoke = useRevokeMemberRewardMutation()
  const [reason, setReason] = React.useState('')
  const [error, setError] = React.useState<string | undefined>()

  function run() {
    setError(undefined)
    revoke
      .mutateAsync({ id: target.id!, reason: reason.trim(), version: target.version! })
      .then(() => {
        toast.success('Reward revoked')
        onClose()
      })
      .catch((e) => setError(noticeFromError(e, 'This member’s reward').text))
  }

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Revoke reward"
      confirmLabel="Revoke"
      destructive
      pending={revoke.isPending}
      confirmDisabled={reason.trim() === ''}
      onConfirm={run}
    >
      <p>
        {target.memberName ?? target.memberMobile} will no longer have “{target.rewardName}”.{' '}
        {REVOKE_SENTENCE}
      </p>
      <LabelledInput
        id="revoke-reason"
        label="Reason"
        maxLength={300}
        value={reason}
        onValueChange={setReason}
        error={error}
      />
    </ConfirmDialog>
  )
}

export { RevokeDialog }
