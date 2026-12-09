import { useEffectiveLadderQuery } from '@/api/membership'
import { usePermissions } from '@/auth/usePermissions'
import type { TierName } from '@/lib/rewards'

/** Tiers of the ladder in effect, and the name for a code (the code itself when unknown). */
export function useRewardTiers() {
  const { has } = usePermissions()
  const ladder = useEffectiveLadderQuery(has('membership.read'))
  const tiers = ladder.data ?? []
  const tierName: TierName = (code) => tiers.find((t) => t.code === code)?.name ?? code
  return { tiers, tierName, canRead: has('membership.read') }
}
