import { useQuery } from '@tanstack/react-query'

import { api, unwrap } from '@/api/client'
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

/**
 * The product behind a variant id. A reward carries only `variantId` and the contract has no read
 * by variant, so the SKU comes from the price matrix and the product from a search for that SKU.
 * Without the permissions, or a single match, the SKU or "a product" stands in.
 */
export function useProductLabel(variantId: string | undefined): string | undefined {
  const { has } = usePermissions()
  const query = useQuery({
    queryKey: ['reward-product', variantId],
    enabled: !!variantId && has('pricing.read'),
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => {
      const matrix = await unwrap(
        api.GET('/api/admin/pricing/variants/{variantId}/matrix', {
          params: { path: { variantId: variantId! } },
        })
      )
      const sku = matrix.skuCode
      if (!sku || !has('catalog.product.read')) {
        return sku ?? null
      }
      const page = await unwrap(
        api.GET('/api/admin/products', {
          params: { query: { pageable: { page: 0, size: 2 }, search: sku } },
        })
      )
      const [only, other] = page.content ?? []
      return only && !other ? `${only.name} (${sku})` : sku
    },
  })
  return query.data ?? undefined
}
