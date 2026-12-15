import { cn } from '@/lib/utils'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  disabled?: boolean
  title?: string
}

/** A small tab strip (role tablist) for switching between a few views of one thing. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-md border p-0.5 text-sm">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded px-3 py-1 disabled:cursor-not-allowed disabled:opacity-50',
            o.value === value ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
