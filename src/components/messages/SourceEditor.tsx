import * as React from 'react'

import { cn } from '@/lib/utils'

export interface SourceEditorHandle {
  /** Puts text where the selection is, in the text as typed. */
  insertText: (text: string) => void
}

export interface SourceEditorProps {
  value: string
  onChange: (value: string) => void
  label: string
  disabled?: boolean
  /** A line the server's refusal names, 1-based. */
  markedLine?: number
  invalid?: boolean
  describedBy?: string
}

/**
 * A plain code editor: a textarea with line numbers. What is typed or pasted is the value, byte
 * for byte — nothing parses, tidies or re-encodes it (D14.13).
 */
const SourceEditor = React.forwardRef<SourceEditorHandle, SourceEditorProps>(function SourceEditor(
  { value, onChange, label, disabled, markedLine, invalid, describedBy },
  ref
) {
  const area = React.useRef<HTMLTextAreaElement>(null)
  const gutter = React.useRef<HTMLDivElement>(null)
  const lines = value.split('\n').length

  React.useImperativeHandle(ref, () => ({
    insertText: (text) => {
      const el = area.current
      if (!el) {
        return
      }
      const start = el.selectionStart
      const end = el.selectionEnd
      const next = value.slice(0, start) + text + value.slice(end)
      onChange(next)
      const caret = start + text.length
      requestAnimationFrame(() => {
        el.focus()
        el.setSelectionRange(caret, caret)
      })
    },
  }))

  return (
    <div
      className={cn(
        'flex overflow-hidden rounded-md border bg-background font-mono text-xs',
        invalid && 'border-destructive'
      )}
    >
      <div
        ref={gutter}
        aria-hidden="true"
        className="select-none overflow-hidden bg-muted py-2 text-right text-muted-foreground"
        style={{ minWidth: '3rem', height: '24rem' }}
      >
        {Array.from({ length: lines }, (_, i) => (
          <div
            key={i}
            data-testid={markedLine === i + 1 ? 'marked-line' : undefined}
            className={cn('px-2 leading-5', markedLine === i + 1 && 'bg-destructive/20 font-bold')}
          >
            {i + 1}
          </div>
        ))}
      </div>
      <textarea
        ref={area}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        value={value}
        disabled={disabled}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        wrap="off"
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => {
          if (gutter.current) {
            gutter.current.scrollTop = e.currentTarget.scrollTop
          }
        }}
        className="w-full flex-1 resize-y bg-transparent p-2 leading-5 outline-none"
        style={{ height: '24rem', whiteSpace: 'pre', overflow: 'auto' }}
      />
    </div>
  )
})

export default SourceEditor
