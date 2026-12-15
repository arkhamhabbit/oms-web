import type { MessageVariable } from '@/lib/messages'
import { placeholder } from '@/lib/messages'
import { Button } from '@/components/ui/button'

/** The message's own variables: what each is, a sample, and a click to put it at the cursor. */
export function VariablesPanel({
  variables,
  disabled,
  onInsert,
}: {
  variables: MessageVariable[]
  disabled?: boolean
  onInsert: (name: string) => void
}) {
  if (variables.length === 0) {
    return <p className="text-sm text-muted-foreground">This message has no variables.</p>
  }
  return (
    <ul aria-label="Variables" className="flex flex-col divide-y text-sm">
      {variables.map((v) => (
        <li key={v.name} className="flex items-start gap-2 py-2 first:pt-0">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2">
              <code className="font-medium">{placeholder(v.name ?? '')}</code>
              {v.required && <span className="text-xs text-destructive">Required</span>}
            </p>
            <p className="text-muted-foreground">{v.description}</p>
            {v.sample ? (
              <p className="text-xs text-muted-foreground">
                Sample: <span className="break-words">{v.sample}</span>
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            aria-label={`Insert ${placeholder(v.name ?? '')}`}
            onClick={() => onInsert(v.name ?? '')}
          >
            Insert
          </Button>
        </li>
      ))}
    </ul>
  )
}
