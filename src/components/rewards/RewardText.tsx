import { ImageOffIcon } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import type { MemberReward, Reward, RewardStatus } from '@/api/rewards'
import { useRewardTiers } from '@/components/rewards/reward-lookups'
import { givesText, productText, REWARD_STATUS_LABEL, rupees, summaryPieces } from '@/lib/rewards'

/** What a reward (or a member's copy of one) gives, with the product named. */
function RewardGives({ terms }: { terms: Reward | MemberReward }) {
  return <>{givesText(terms, productText(terms.product))}</>
}

/**
 * The one sentence that says what a reward does. `product` names the product when the reward is
 * not yet saved (the form), where the response's `product` does not exist.
 */
function RewardSentence({ reward, product }: { reward: Reward; product?: string }) {
  const { tierName } = useRewardTiers()
  return (
    <>
      {summaryPieces(reward, tierName, product ?? productText(reward.product)).map(
        (piece, index) =>
          typeof piece === 'string' ? piece : <strong key={index}>{piece.strong}</strong>
      )}
    </>
  )
}

/** The reward's product as the response carries it: name, variant, MRP, a thumbnail, archived. */
function RewardProductLine({ product }: { product: Reward['product'] }) {
  if (!product) {
    return null
  }
  const src =
    product.thumbKey && /^https?:\/\//.test(product.thumbKey) ? product.thumbKey : undefined
  return (
    <div className="flex items-center gap-3 text-sm" data-testid="reward-product">
      <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
        {src ? (
          <img src={src} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <ImageOffIcon className="size-4 text-muted-foreground" aria-label="No image" />
        )}
      </div>
      <div className="min-w-0">
        <div className="truncate font-medium">
          {product.productName}
          {product.variantLabel ? ` — ${product.variantLabel}` : ''}
          {product.archived && (
            <Badge variant="outline" className="ml-2">
              Archived
            </Badge>
          )}
        </div>
        <div className="text-xs text-muted-foreground">
          {product.skuCode}
          {product.mrpMinor !== undefined && ` · MRP ${rupees(product.mrpMinor)}`}
        </div>
      </div>
    </div>
  )
}

function RewardStatusBadge({ status }: { status: RewardStatus | undefined }) {
  if (!status) {
    return null
  }
  const variant = status === 'ACTIVE' ? 'default' : status === 'DRAFT' ? 'secondary' : 'outline'
  return <Badge variant={variant}>{REWARD_STATUS_LABEL[status]}</Badge>
}

export { RewardGives, RewardProductLine, RewardSentence, RewardStatusBadge }
