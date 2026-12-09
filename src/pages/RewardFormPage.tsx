import * as React from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { LabelledInput } from '@/components/form/LabelledInput'
import { MoneyInput } from '@/components/form/MoneyInput'
import { BackLink, DetailError } from '@/components/common/PageParts'
import { NoticeBanner, noticeFromError, type Notice } from '@/components/common/NoticeBanner'
import { MediaPicker, pickedFromRef, type PickedMedia } from '@/components/media/MediaPicker'
import { VariantPicker } from '@/components/pricing/VariantPicker'
import { RewardProductLine, RewardSentence } from '@/components/rewards/RewardText'
import { useRewardTiers } from '@/components/rewards/reward-lookups'
import { useBreadcrumb } from '@/layouts/breadcrumb-context'
import type { Variant } from '@/api/products'
import {
  useRewardQuery,
  useSaveRewardMutation,
  type Reward,
  type RewardDistribution,
  type RewardKind,
} from '@/api/rewards'
import {
  ENDED_NOTICE,
  formErrors,
  formOf,
  FROZEN_NOTICE,
  needsOrderSupport,
  productText,
  requestOf,
  REWARD_KIND_LABEL,
  SAMPLE_NOTE,
  STOCK_NOTICE,
  type RewardForm,
} from '@/lib/rewards'
import { isApiError } from '@/lib/api-error'
import { MEDIA_PLACES } from '@/lib/media-rules'

const KIND_LINES: Record<RewardKind, string> = {
  BITS: 'Bits added to their balance when they claim.',
  CARROTS: 'Carrots added to their balance when they claim.',
  PRODUCT: 'A product added to an order, free or for ₹1.',
  DISCOUNT: 'A percentage off one order.',
}

const DISTRIBUTIONS: { value: RewardDistribution; title: string; line: string }[] = [
  {
    value: 'TIER_REACHED',
    title: 'On reaching a tier',
    line: 'Given once to each member when they reach the tier.',
  },
  {
    value: 'OPEN',
    title: 'Open offer',
    line: 'Any member in these tiers can claim it while it is on.',
  },
  {
    value: 'GRANT_ONLY',
    title: 'Only when granted by hand',
    line: 'Nobody gets it until you grant it.',
  },
]

/** The request fields that have a control here; a refusal naming one is shown beside it. */
const FIELDS = [
  'bitsAmount',
  'carrotsMinor',
  'variantId',
  'productQuantity',
  'productUnitPriceMinor',
  'discountPercent',
  'discountLimitMinor',
  'claimCostBits',
  'tierCodes',
  'perMemberLimit',
  'claimWithinDays',
  'useWithinDays',
  'offeredUntil',
  'totalCap',
  'name',
  'description',
  'label',
  'pictureMediaId',
]

function Choice({
  group,
  checked,
  onSelect,
  title,
  line,
}: {
  group: string
  checked: boolean
  onSelect: () => void
  title: string
  line?: string
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-md border p-3 has-checked:border-primary has-disabled:cursor-default has-disabled:opacity-60">
      <input
        type="radio"
        name={group}
        aria-label={title}
        className="mt-1 accent-primary"
        checked={checked}
        onChange={onSelect}
      />
      <span className="text-sm">
        <span className="font-medium">{title}</span>
        {line && <span className="block text-muted-foreground">{line}</span>}
      </span>
    </label>
  )
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null
}

/** A question's card; `locked` makes every control in it read-only at once. */
function Section({
  title,
  locked,
  children,
}: {
  title: string
  locked?: boolean
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <fieldset disabled={locked} aria-label={title} className="flex min-w-0 flex-col gap-3">
          {children}
        </fieldset>
      </CardContent>
    </Card>
  )
}

function RewardFormPage() {
  const { id } = useParams()
  const query = useRewardQuery(id)
  useBreadcrumb([
    { label: 'Rewards', to: '/rewards' },
    { label: id ? (query.data?.name ?? 'Reward') : 'New reward' },
  ])

  if (id && query.isError) {
    return (
      <DetailError
        error={query.error}
        noun="reward"
        back={{ to: '/rewards', label: 'Rewards' }}
        permission="rewards.read"
      />
    )
  }
  if (id && !query.data) {
    return <p className="text-sm text-muted-foreground">Loading…</p>
  }
  return (
    <Form
      key={`${id ?? 'new'}-${query.data?.version ?? 0}`}
      reward={id ? query.data : undefined}
      onReload={() => void query.refetch()}
    />
  )
}

function Form({ reward, onReload }: { reward?: Reward; onReload: () => void }) {
  const navigate = useNavigate()
  const save = useSaveRewardMutation(reward)
  const { tiers, canRead } = useRewardTiers()
  const [form, setForm] = React.useState<RewardForm>(() => formOf(reward))
  /** `undefined` until the admin picks or removes: the reward keeps its picture. */
  const [picked, setPicked] = React.useState<PickedMedia | null | undefined>()
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [notice, setNotice] = React.useState<Notice | undefined>()

  const frozen = !!reward && reward.status !== 'DRAFT'
  const ended = reward?.status === 'ENDED'
  const capCannotBeAdded = reward?.status === 'ACTIVE' && !reward.totalCap
  const picture: PickedMedia | null =
    picked !== undefined ? picked : pickedFromRef(reward?.picture, reward?.pictureMediaId)
  /** The product just chosen in this form; until then the saved reward's own. */
  const [chosen, setChosen] = React.useState<Variant | undefined>()
  const shown =
    chosen && chosen.id === form.variantId
      ? `${chosen.name ?? chosen.skuCode ?? 'Chosen product'}`
      : reward && reward.variantId === form.variantId
        ? productText(reward.product)
        : undefined
  const request = requestOf(form, picture?.id, reward)

  function set<K extends keyof RewardForm>(key: K, value: RewardForm[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function toggleTier(code: string) {
    if (form.distribution === 'TIER_REACHED') {
      set('tierCodes', [code])
    } else if (form.tierCodes.includes(code)) {
      set(
        'tierCodes',
        form.tierCodes.filter((c) => c !== code)
      )
    } else {
      set('tierCodes', [...form.tierCodes, code])
    }
  }

  function refused(error: unknown) {
    if (!isApiError(error) || error.code !== 'VALIDATION_FAILED') {
      setNotice(noticeFromError(error, 'This reward'))
      return
    }
    const beside: Record<string, string> = {}
    const rest: string[] = []
    for (const fieldError of error.fieldErrors) {
      const name = fieldError.field.replace(/\[.*$/, '')
      if (FIELDS.includes(name)) {
        beside[name] = fieldError.message
      } else {
        rest.push(fieldError.message)
      }
    }
    setErrors(beside)
    if (rest.length > 0 || error.fieldErrors.length === 0) {
      setNotice({ text: rest.join(' ') || error.message, traceId: error.traceId, stale: false })
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setNotice(undefined)
    const own = formErrors(form, reward)
    setErrors(own)
    if (Object.keys(own).length > 0) {
      return
    }
    save
      .mutateAsync(request)
      .then((saved) => {
        toast.success(reward ? 'Reward saved' : 'Draft saved')
        navigate(`/rewards/${saved.id}`)
      })
      .catch(refused)
  }

  const number = (
    key: 'bits' | 'quantity' | 'percent' | 'cost' | 'perMemberLimit' | 'claimDays' | 'useDays',
    field: string,
    label: string,
    hint?: string
  ) => (
    <LabelledInput
      id={`reward-${field}`}
      label={label}
      hint={hint}
      inputMode="numeric"
      className="max-w-xs"
      value={form[key]}
      error={errors[field]}
      onValueChange={(value) => set(key, value)}
    />
  )

  return (
    <form onSubmit={submit} className="flex max-w-3xl flex-col gap-4" noValidate>
      <BackLink
        to={reward ? `/rewards/${reward.id}` : '/rewards'}
        label={reward ? 'Back to the reward' : 'Rewards'}
      />
      {frozen && (
        <p role="note" className="rounded-md border bg-muted p-3 text-sm">
          {ended ? ENDED_NOTICE : FROZEN_NOTICE}
        </p>
      )}
      {notice && (
        <NoticeBanner notice={notice} onReload={onReload} onDismiss={() => setNotice(undefined)} />
      )}

      <Section title="What does the member get?" locked={frozen}>
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(KIND_LINES) as RewardKind[]).map((kind) => (
            <Choice
              key={kind}
              group="kind"
              title={REWARD_KIND_LABEL[kind]}
              line={KIND_LINES[kind]}
              checked={form.kind === kind}
              onSelect={() => set('kind', kind)}
            />
          ))}
        </div>
        {form.kind === 'BITS' && number('bits', 'bitsAmount', 'Bits given')}
        {form.kind === 'CARROTS' && (
          <div className="grid max-w-xs gap-1.5">
            <Label htmlFor="reward-carrots">Carrots given (₹)</Label>
            <MoneyInput
              id="reward-carrots"
              valueMinor={form.carrotsMinor}
              onValueMinorChange={(value) => set('carrotsMinor', value)}
            />
            <FieldError message={errors.carrotsMinor} />
          </div>
        )}
        {form.kind === 'PRODUCT' && (
          <>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Product</span>
              {form.variantId ? (
                <div className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    {reward?.product && reward.variantId === form.variantId ? (
                      <RewardProductLine product={reward.product} />
                    ) : (
                      <span className="truncate">{shown ?? 'Chosen product'}</span>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => set('variantId', '')}
                  >
                    Change
                  </Button>
                </div>
              ) : (
                <>
                  <VariantPicker
                    actionLabel="Choose"
                    ariaLabel="Find a product or SKU"
                    onPick={(variantId, variant) => {
                      set('variantId', variantId)
                      setChosen(variant)
                    }}
                  />
                  <p className="text-sm text-muted-foreground">{SAMPLE_NOTE}</p>
                </>
              )}
              <FieldError message={errors.variantId} />
              <p role="note" className="text-sm text-muted-foreground">
                {STOCK_NOTICE}
              </p>
            </div>
            {number('quantity', 'productQuantity', 'Quantity')}
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Price in the order</span>
              <div className="flex gap-2">
                {([0, 100] as const).map((price) => (
                  <Choice
                    key={price}
                    group="price"
                    title={price === 0 ? 'Free' : '₹1'}
                    checked={form.productPriceMinor === price}
                    onSelect={() => set('productPriceMinor', price)}
                  />
                ))}
              </div>
              <FieldError message={errors.productUnitPriceMinor} />
            </div>
          </>
        )}
        {form.kind === 'DISCOUNT' && (
          <>
            {number('percent', 'discountPercent', 'Percent off')}
            <div className="grid max-w-xs gap-1.5">
              <Label htmlFor="reward-discountLimit">Up to (₹, optional)</Label>
              <MoneyInput
                id="reward-discountLimit"
                valueMinor={form.limitMinor}
                onValueMinorChange={(value) => set('limitMinor', value)}
              />
              <p className="text-sm text-muted-foreground">
                The most a member can take off one order. Leave blank for no limit.
              </p>
              <FieldError message={errors.discountLimitMinor} />
            </div>
          </>
        )}
      </Section>

      <Section title="What does it cost to claim?" locked={frozen}>
        <div className="flex gap-2">
          <Choice
            group="cost"
            title="Free"
            checked={!form.paid}
            onSelect={() => set('paid', false)}
          />
          <Choice
            group="cost"
            title="A number of Bits"
            checked={form.paid}
            onSelect={() => set('paid', true)}
          />
        </div>
        {form.paid ? (
          number('cost', 'claimCostBits', 'Bits it costs', 'Spent when claimed, never returned.')
        ) : (
          <FieldError message={errors.claimCostBits} />
        )}
      </Section>

      <Section title="Who gets it, and when?" locked={frozen}>
        <div className="grid gap-2">
          {DISTRIBUTIONS.map(({ value, title, line }) => (
            <Choice
              key={value}
              group="distribution"
              title={title}
              line={line}
              checked={form.distribution === value}
              onSelect={() => {
                set('distribution', value)
                if (value === 'TIER_REACHED') {
                  set('tierCodes', form.tierCodes.slice(0, 1))
                }
              }}
            />
          ))}
        </div>
        {form.distribution !== 'GRANT_ONLY' && (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">
              {form.distribution === 'OPEN' ? 'Tiers' : 'Tier'}
            </span>
            {!canRead && (
              <p className="text-sm text-muted-foreground">
                Choosing a tier needs the <code>membership.read</code> permission.
              </p>
            )}
            <div className="flex flex-wrap gap-4">
              {tiers.map((tier) => (
                <label key={tier.code} className="flex items-center gap-2 text-sm">
                  {form.distribution === 'OPEN' ? (
                    <Checkbox
                      aria-label={tier.name}
                      checked={form.tierCodes.includes(tier.code!)}
                      onCheckedChange={() => toggleTier(tier.code!)}
                    />
                  ) : (
                    <input
                      type="radio"
                      name="tier"
                      aria-label={tier.name}
                      className="accent-primary"
                      checked={form.tierCodes[0] === tier.code}
                      onChange={() => toggleTier(tier.code!)}
                    />
                  )}
                  {tier.name}
                </label>
              ))}
            </div>
            <FieldError message={errors.tierCodes} />
          </div>
        )}
        {form.distribution === 'OPEN' &&
          number('perMemberLimit', 'perMemberLimit', 'Times one member may claim it')}
        {form.distribution === 'TIER_REACHED' && (
          <p className="text-sm text-muted-foreground">
            Members already in this tier are not given it automatically — use Grant to a tier.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          You can also grant any reward by hand once it is on.
        </p>
      </Section>

      <Section title="How long is it valid?" locked={ended}>
        <fieldset disabled={frozen} aria-label="Claim and use days" className="flex flex-col gap-3">
          {form.distribution !== 'OPEN' &&
            number(
              'claimDays',
              'claimWithinDays',
              'Days to claim it',
              'Counted from when it is given.'
            )}
          {needsOrderSupport(form.kind) &&
            number('useDays', 'useWithinDays', 'Days to use it after claiming')}
        </fieldset>
        <LabelledInput
          id="reward-offeredUntil"
          label="Offered until (optional, India time)"
          type="datetime-local"
          className="max-w-xs"
          value={form.offeredUntil}
          error={errors.offeredUntil}
          onValueChange={(value) => set('offeredUntil', value)}
        />
        <LabelledInput
          id="reward-totalCap"
          label="Total cap (optional)"
          inputMode="numeric"
          className="max-w-xs"
          disabled={capCannotBeAdded}
          hint={
            capCannotBeAdded
              ? 'A cap cannot be added once a reward is on.'
              : reward?.status === 'ACTIVE'
                ? 'It can be raised or removed, not lowered.'
                : 'The most that are ever handed out.'
          }
          value={form.cap}
          error={errors.totalCap}
          onValueChange={(value) => set('cap', value)}
        />
      </Section>

      <Section title="How it looks in the app">
        <LabelledInput
          id="reward-name"
          label="Name"
          value={form.name}
          error={errors.name}
          onValueChange={(value) => set('name', value)}
        />
        <LabelledInput
          id="reward-description"
          label="Description"
          maxLength={300}
          value={form.description}
          error={errors.description}
          onValueChange={(value) => set('description', value)}
        />
        <LabelledInput
          id="reward-label"
          label="Label (the chip, optional)"
          maxLength={30}
          className="max-w-xs"
          placeholder="Free Sample, ₹1 Deal"
          value={form.label}
          error={errors.label}
          onValueChange={(value) => set('label', value)}
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Picture (optional)</span>
          <MediaPicker
            label="picture"
            value={picture}
            onChange={setPicked}
            place={MEDIA_PLACES.rewardPicture}
          />
          <FieldError message={errors.pictureMediaId} />
        </div>
      </Section>

      <p data-testid="reward-summary" className="rounded-md border bg-muted p-3 text-sm">
        <RewardSentence reward={request} product={shown} />
      </p>
      <div>
        <Button type="submit" disabled={save.isPending}>
          {reward ? 'Save changes' : 'Save draft'}
        </Button>
      </div>
    </form>
  )
}

export default RewardFormPage
