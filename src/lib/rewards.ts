/**
 * Rewards in the admin's words (section 15), and the form's state. The summary sentence here is
 * the one the form, the list, the reward's page and the confirm dialogs all show.
 */
import type {
  MemberReward,
  Reward,
  RewardDistribution,
  RewardInput,
  RewardKind,
} from '@/api/rewards'
import { minorToMajorString } from '@/lib/money'
import { formatDateTime } from '@/lib/dates'

export const REWARD_STATUS_LABEL = { DRAFT: 'Draft', ACTIVE: 'On', ENDED: 'Ended' } as const
export const REWARD_KIND_LABEL = {
  BITS: 'Bits',
  CARROTS: 'Carrots',
  PRODUCT: 'A product',
  DISCOUNT: 'A discount',
} as const
export const REWARD_DISTRIBUTION_LABEL = {
  TIER_REACHED: 'On reaching a tier',
  OPEN: 'Open offer',
  GRANT_ONLY: 'Granted by hand',
} as const
export const MEMBER_REWARD_STATUS_LABEL = {
  NEW: 'New',
  CLAIMED: 'Claimed',
  USED: 'Used',
  EXPIRED: 'Expired',
  REVOKED: 'Revoked',
} as const

export const STOCK_NOTICE =
  'This takes real stock. Make sure the product has stock, or members will be told it is out of stock when they add it to an order.'
export const SAMPLE_NOTE = 'This can be a product that is not on sale, such as a sample.'
export const FROZEN_NOTICE =
  'This reward is on. What it gives, its cost, who gets it and its validity can no longer be changed — members may already hold it. To change them, duplicate it.'
export const ENDED_NOTICE =
  'This reward has ended. Only its name, description, label and picture can be changed.'
export const END_SENTENCE =
  'No one new will get this reward. Members who already hold it keep it. This cannot be undone.'
export const REVOKE_SENTENCE = 'Bits the member spent to claim it are not returned.'

/** Product and discount rewards are used in an order, so they have a use-by window after claiming. */
export const needsOrderSupport = (kind: RewardKind | undefined) =>
  kind === 'PRODUCT' || kind === 'DISCOUNT'

export const canRevoke = (reward: MemberReward) =>
  reward.status === 'NEW' || reward.status === 'CLAIMED'

const count = (n: number) => n.toLocaleString('en-IN')

/** Paise as `₹20` or `₹20.50`. */
export function rupees(minor: number): string {
  const [whole, paise] = minorToMajorString(minor).split('.')
  return `₹${count(Number(whole))}${paise === '00' ? '' : `.${paise}`}`
}

type Terms = Pick<
  Reward,
  | 'kind'
  | 'bitsAmount'
  | 'carrotsMinor'
  | 'productQuantity'
  | 'productUnitPriceMinor'
  | 'discountPercent'
  | 'discountLimitMinor'
>

type RewardProduct = NonNullable<Reward['product']>

/** "Oats Bar (Chocolate)", with "— archived" when the product has been archived since. */
export function productText(product: RewardProduct | undefined): string | undefined {
  if (!product?.productName) {
    return undefined
  }
  const variant = product.variantLabel ? ` (${product.variantLabel})` : ''
  return `${product.productName}${variant}${product.archived ? ' — archived' : ''}`
}

/** "250 Bits", "₹20 Carrots", "Free: {product} × 1", "₹1 deal: {product}", "20% off one order". */
export function givesText(terms: Terms, product = 'a product'): string {
  switch (terms.kind) {
    case 'BITS':
      return terms.bitsAmount ? `${count(terms.bitsAmount)} Bits` : '… Bits'
    case 'CARROTS':
      return terms.carrotsMinor ? `${rupees(terms.carrotsMinor)} Carrots` : '… Carrots'
    case 'PRODUCT': {
      const quantity = terms.productQuantity ?? 1
      if (!terms.productUnitPriceMinor) {
        return `Free: ${product} × ${quantity}`
      }
      const many = quantity > 1 ? ` × ${quantity}` : ''
      return `${rupees(terms.productUnitPriceMinor)} deal: ${product}${many}`
    }
    case 'DISCOUNT':
      return `${terms.discountPercent ?? '…'}% off one order${
        terms.discountLimitMinor ? `, up to ${rupees(terms.discountLimitMinor)}` : ''
      }`
    default:
      return ''
  }
}

export const costText = (cost: number | undefined) => (cost ? `${count(cost)} Bits` : 'Free')

export type TierName = (code: string) => string

/** "On reaching Active", "Open to Sprout, Active", "Granted by hand". */
export function whoText(
  reward: Pick<Reward, 'distribution' | 'tierCodes'>,
  tierName: TierName
): string {
  const tiers = (reward.tierCodes ?? []).map(tierName).join(', ')
  if (reward.distribution === 'TIER_REACHED') {
    return `On reaching ${tiers || '…'}`
  }
  if (reward.distribution === 'OPEN') {
    return `Open to ${tiers || '…'}`
  }
  return 'Granted by hand'
}

/** A piece of the summary sentence; `strong` pieces are the ones the admin chose. */
export type Piece = string | { strong: string }

export function summaryPieces(
  reward: Reward,
  tierName: TierName,
  product = productText(reward.product)
): Piece[] {
  const gives = { strong: givesText(reward, product) }
  const cost = reward.claimCostBits ? `for ${count(reward.claimCostBits)} Bits` : 'free to claim'
  const tiers = { strong: (reward.tierCodes ?? []).map(tierName).join(', ') || '…' }
  const days = (n: number | undefined) => ({ strong: n === 1 ? '1 day' : `${n ?? '…'} days` })
  const pieces: Piece[] = []

  if (reward.distribution === 'OPEN') {
    const limit = reward.perMemberLimit ?? 1
    pieces.push('Members in ', tiers, ' can claim ', gives, `, ${cost}, `)
    pieces.push(limit === 1 ? 'once each' : `up to ${limit} times each`, ', while it is on')
  } else {
    if (reward.distribution === 'TIER_REACHED') {
      pieces.push('Members who reach ', tiers)
    } else {
      pieces.push('Members granted it by hand')
    }
    pieces.push(' get ', gives, `, ${cost}, within `, days(reward.claimWithinDays))
  }
  if (needsOrderSupport(reward.kind)) {
    pieces.push(', and use it within ', days(reward.useWithinDays), ' of claiming')
  }
  pieces.push('.')
  if (reward.offeredUntil) {
    pieces.push(' Offered until ', { strong: formatDateTime(reward.offeredUntil) }, '.')
  }
  if (reward.totalCap) {
    pieces.push(' At most ', { strong: count(reward.totalCap) }, ' are handed out.')
  }
  return pieces
}

export const plainSummary = (pieces: Piece[]) =>
  pieces.map((p) => (typeof p === 'string' ? p : p.strong)).join('')

export function sourceText(reward: MemberReward, tierName: TierName): string {
  switch (reward.source) {
    case 'TIER_REACHED':
      return `Reached ${reward.sourceRef ? tierName(reward.sourceRef) : 'a tier'}`
    case 'ADMIN_GRANT':
      return reward.grantBatchId ? 'Granted to a tier' : 'Granted by hand'
    case 'OPEN_OFFER':
      return 'Claimed from the open offer'
    case 'STREAK_MILESTONE':
      return 'Streak milestone'
    default:
      return ''
  }
}

// --- The form ----------------------------------------------------------------------------------

export interface RewardForm {
  kind: RewardKind
  bits: string
  carrotsMinor: number | null
  variantId: string
  quantity: string
  productPriceMinor: 0 | 100
  percent: string
  limitMinor: number | null
  paid: boolean
  cost: string
  distribution: RewardDistribution
  tierCodes: string[]
  perMemberLimit: string
  claimDays: string
  useDays: string
  /** `datetime-local`, read as India time. */
  offeredUntil: string
  cap: string
  name: string
  description: string
  label: string
}

const text = (n: number | undefined | null) => (n === undefined || n === null ? '' : String(n))

/** An instant as the India wall-clock value a `datetime-local` input holds. */
export function toIndiaLocal(instant: string | undefined): string {
  if (!instant) {
    return ''
  }
  return new Date(new Date(instant).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 16)
}

export function fromIndiaLocal(local: string): string | undefined {
  const date = new Date(`${local}:00+05:30`)
  return local && !Number.isNaN(date.getTime()) ? date.toISOString() : undefined
}

export function formOf(reward: Reward | undefined): RewardForm {
  return {
    kind: reward?.kind ?? 'BITS',
    bits: text(reward?.bitsAmount),
    carrotsMinor: reward?.carrotsMinor ?? null,
    variantId: reward?.variantId ?? '',
    quantity: text(reward?.productQuantity) || '1',
    productPriceMinor: reward?.productUnitPriceMinor ? 100 : 0,
    percent: text(reward?.discountPercent),
    limitMinor: reward?.discountLimitMinor ?? null,
    paid: !!reward?.claimCostBits,
    cost: reward?.claimCostBits ? String(reward.claimCostBits) : '',
    distribution: reward?.distribution ?? 'TIER_REACHED',
    tierCodes: reward?.tierCodes ?? [],
    perMemberLimit: text(reward?.perMemberLimit) || '1',
    claimDays: text(reward?.claimWithinDays),
    useDays: text(reward?.useWithinDays),
    offeredUntil: toIndiaLocal(reward?.offeredUntil),
    cap: text(reward?.totalCap),
    name: reward?.name ?? '',
    description: reward?.description ?? '',
    label: reward?.label ?? '',
  }
}

const whole = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : undefined)

/**
 * The request for a form: only the fields of its kind and distribution, money in paise. `original`
 * keeps the offer end's exact instant when the admin did not touch it.
 */
export function requestOf(
  form: RewardForm,
  pictureMediaId: string | undefined,
  original?: Reward
): RewardInput {
  const { kind, distribution } = form
  const untouched = form.offeredUntil === toIndiaLocal(original?.offeredUntil)
  return {
    kind,
    ...(kind === 'BITS' && { bitsAmount: whole(form.bits) }),
    ...(kind === 'CARROTS' && { carrotsMinor: form.carrotsMinor ?? undefined }),
    ...(kind === 'PRODUCT' && {
      variantId: form.variantId || undefined,
      productQuantity: whole(form.quantity),
      productUnitPriceMinor: form.productPriceMinor,
    }),
    ...(kind === 'DISCOUNT' && {
      discountPercent: whole(form.percent),
      discountLimitMinor: form.limitMinor || undefined,
    }),
    claimCostBits: form.paid ? (whole(form.cost) ?? 0) : 0,
    distribution,
    ...(distribution !== 'GRANT_ONLY' && { tierCodes: form.tierCodes }),
    ...(distribution === 'OPEN'
      ? { perMemberLimit: whole(form.perMemberLimit) }
      : { claimWithinDays: whole(form.claimDays) }),
    ...(needsOrderSupport(kind) && { useWithinDays: whole(form.useDays) }),
    offeredUntil: untouched ? original?.offeredUntil : fromIndiaLocal(form.offeredUntil),
    totalCap: whole(form.cap),
    name: form.name.trim(),
    description: form.description.trim(),
    label: form.label.trim() || undefined,
    pictureMediaId,
  }
}

/**
 * What the console can refuse itself: text where a whole number belongs (it would otherwise be
 * left out of the request), and lowering the cap of a reward that is on. OMS checks the rest.
 */
export function formErrors(form: RewardForm, original?: Reward): Record<string, string> {
  const errors: Record<string, string> = {}
  const numbers: [string, string, boolean][] = [
    ['bitsAmount', form.bits, form.kind === 'BITS'],
    ['productQuantity', form.quantity, form.kind === 'PRODUCT'],
    ['discountPercent', form.percent, form.kind === 'DISCOUNT'],
    ['claimCostBits', form.cost, form.paid],
    ['perMemberLimit', form.perMemberLimit, form.distribution === 'OPEN'],
    ['claimWithinDays', form.claimDays, form.distribution !== 'OPEN'],
    ['useWithinDays', form.useDays, needsOrderSupport(form.kind)],
    ['totalCap', form.cap, true],
  ]
  for (const [field, value, used] of numbers) {
    if (used && value.trim() !== '' && whole(value) === undefined) {
      errors[field] = 'Enter a whole number.'
    }
  }
  if (form.paid && !whole(form.cost)) {
    errors.claimCostBits = 'Enter how many Bits claiming costs.'
  }
  const cap = whole(form.cap)
  if (original?.status === 'ACTIVE' && original.totalCap && cap && cap < original.totalCap) {
    errors.totalCap = `The cap can be raised or removed, not lowered below ${count(original.totalCap)}.`
  }
  return errors
}
