import { Badge } from '@/components/ui/badge'
import type { MemberReward, Reward, RewardStatus } from '@/api/rewards'
import { useProductLabel, useRewardTiers } from '@/components/rewards/reward-lookups'
import { givesText, REWARD_STATUS_LABEL, summaryPieces } from '@/lib/rewards'

/** What a reward (or a member's copy of one) gives, with the product named. */
function RewardGives({ terms }: { terms: Reward | MemberReward }) {
  const product = useProductLabel(terms.kind === 'PRODUCT' ? terms.variantId : undefined)
  return <>{givesText(terms, product)}</>
}

/** The one sentence that says what a reward does. */
function RewardSentence({ reward }: { reward: Reward }) {
  const { tierName } = useRewardTiers()
  const product = useProductLabel(reward.kind === 'PRODUCT' ? reward.variantId : undefined)
  return (
    <>
      {summaryPieces(reward, tierName, product).map((piece, index) =>
        typeof piece === 'string' ? piece : <strong key={index}>{piece.strong}</strong>
      )}
    </>
  )
}

function RewardStatusBadge({ status }: { status: RewardStatus | undefined }) {
  if (!status) {
    return null
  }
  const variant = status === 'ACTIVE' ? 'default' : status === 'DRAFT' ? 'secondary' : 'outline'
  return <Badge variant={variant}>{REWARD_STATUS_LABEL[status]}</Badge>
}

export { RewardGives, RewardSentence, RewardStatusBadge }
