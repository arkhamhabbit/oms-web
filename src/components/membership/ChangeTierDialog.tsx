import * as React from 'react'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { FilterSelect } from '@/components/common/FilterSelect'
import { LabelledInput } from '@/components/form/LabelledInput'
import { TierBadge } from '@/components/membership/TierBadge'
import {
  useEffectiveLadderQuery,
  useSetUserTierMutation,
  useUserTierQuery,
  type UserTier,
} from '@/api/membership'
import { ApiClientError, isApiError } from '@/lib/api-error'
import { noticeFromError } from '@/components/common/NoticeBanner'
import { tierChangeSentence, TIER_CONFLICT_SENTENCE, TIER_RULES_SENTENCE } from '@/lib/membership'

/**
 * Sets a member's tier by hand. The version sent is the one read from the tier; a 409 re-reads it
 * and keeps the dialog open with the reason typed, a 422 shows the server's sentence as it comes.
 */
function ChangeTierDialog({
  userId,
  state,
  onClose,
}: {
  userId: string
  state: UserTier
  onClose: () => void
}) {
  const ladder = useEffectiveLadderQuery()
  const tierQuery = useUserTierQuery(userId)
  const set = useSetUserTierMutation(userId)
  const [tierCode, setTierCode] = React.useState('')
  const [reason, setReason] = React.useState('')
  const [error, setError] = React.useState<string | undefined>()

  const live = tierQuery.data ?? state
  const tiers = [...(ladder.data ?? [])].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
  const current = live.tier
  const offered = tiers.filter((t) => t.code !== current?.tierCode)
  const target = tiers.find((t) => t.code === tierCode)
  const sentence = tierChangeSentence(
    tiers,
    { rank: current?.rank },
    target ? { code: target.code, name: target.name, rank: target.rank } : undefined
  )

  function run() {
    setError(undefined)
    set
      .mutateAsync({ tierCode, reason: reason.trim(), version: live.version! })
      .then(() => {
        toast.success('Tier changed')
        onClose()
      })
      .catch((e) => {
        if (e instanceof ApiClientError && e.status === 409) {
          setError(TIER_CONFLICT_SENTENCE)
          setTierCode('')
          void tierQuery.refetch()
        } else if (isApiError(e) && e.code === 'BUSINESS_RULE_VIOLATION') {
          setError(e.message)
        } else {
          setError(noticeFromError(e, 'This member').text)
        }
      })
  }

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Change tier"
      confirmLabel="Change tier"
      pending={set.isPending}
      confirmDisabled={!tierCode || reason.trim() === ''}
      onConfirm={run}
    >
      <p className="flex items-center gap-2">
        Current tier: <TierBadge code={current?.tierCode} name={current?.tierName} />
      </p>
      <FilterSelect
        ariaLabel="New tier"
        allLabel="Choose a tier"
        className="w-full"
        value={tierCode}
        onChange={setTierCode}
        options={offered.map((t) => ({ value: t.code!, label: t.name! }))}
      />
      <LabelledInput
        id="change-tier-reason"
        label="Reason (required)"
        value={reason}
        onValueChange={setReason}
        error={error}
      />
      <p>{TIER_RULES_SENTENCE}</p>
      {sentence && <p>{sentence}</p>}
    </ConfirmDialog>
  )
}

export { ChangeTierDialog }
