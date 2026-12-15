import * as React from 'react'

import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import type { RichEditorHandle } from '@/components/messages/RichEditor'
import { Segmented } from '@/components/messages/Segmented'
import SourceEditor, { type SourceEditorHandle } from '@/components/messages/SourceEditor'
import {
  VISUAL_CANNOT_PROMISE,
  VISUAL_WARNING,
  WHOLE_DOCUMENT_WHY,
  isWholeDocument,
  mayBeSimplified,
  type EditorMode,
} from '@/lib/messages'

// TinyMCE is large: it is fetched only when someone opens the Visual mode.
const RichEditor = React.lazy(() => import('@/components/messages/RichEditor'))

export interface EmailBodyEditorHandle {
  insertText: (text: string) => void
}

export interface EmailBodyEditorProps {
  /** The body as it will be saved: the source of truth. */
  value: string
  onChange: (value: string) => void
  mode: EditorMode
  onModeChange: (mode: EditorMode) => void
  disabled?: boolean
  markedLine?: number
  invalid?: boolean
  describedBy?: string
}

/**
 * The email body in two modes. Source is a plain code editor and saves exactly what is typed.
 * Visual is TinyMCE, which re-serialises what it shows, so it is offered only for a simple
 * fragment and writes back only what the admin edited in it.
 */
const EmailBodyEditor = React.forwardRef<EmailBodyEditorHandle, EmailBodyEditorProps>(
  function EmailBodyEditor(
    { value, onChange, mode, onModeChange, disabled, markedLine, invalid, describedBy },
    ref
  ) {
    const source = React.useRef<SourceEditorHandle>(null)
    const rich = React.useRef<RichEditorHandle>(null)
    const [asking, setAsking] = React.useState(false)
    const warned = React.useRef(false)
    const wholeDocument = isWholeDocument(value)

    React.useImperativeHandle(ref, () => ({
      insertText: (text) => (mode === 'source' ? source.current : rich.current)?.insertText(text),
    }))

    function wantVisual() {
      if (!warned.current && mayBeSimplified(value)) {
        setAsking(true)
        return
      }
      onModeChange('visual')
    }

    return (
      <div className="flex flex-col gap-2">
        <Segmented
          label="Editor mode"
          value={mode}
          onChange={(next) => (next === 'visual' ? wantVisual() : onModeChange('source'))}
          options={[
            { value: 'source', label: 'Source' },
            {
              value: 'visual',
              label: 'Visual',
              disabled: wholeDocument,
              title: wholeDocument ? WHOLE_DOCUMENT_WHY : undefined,
            },
          ]}
        />
        {wholeDocument && <p className="text-xs text-muted-foreground">{WHOLE_DOCUMENT_WHY}</p>}
        {mode === 'source' ? (
          <SourceEditor
            ref={source}
            label="Email body"
            value={value}
            onChange={onChange}
            disabled={disabled}
            markedLine={markedLine}
            invalid={invalid}
            describedBy={describedBy}
          />
        ) : (
          <>
            <p className="text-xs text-muted-foreground">{VISUAL_CANNOT_PROMISE}</p>
            <React.Suspense
              fallback={<p className="text-sm text-muted-foreground">Loading the visual editor…</p>}
            >
              <RichEditor
                ref={rich}
                label="Email body (visual)"
                value={value}
                onEdit={onChange}
                disabled={disabled}
              />
            </React.Suspense>
          </>
        )}
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title="Switch to the visual editor?"
          confirmLabel="Switch to Visual"
          onConfirm={() => {
            warned.current = true
            setAsking(false)
            onModeChange('visual')
          }}
        >
          <p>{VISUAL_WARNING}</p>
          <p>Nothing is changed unless you edit in Visual. Cancel to stay in Source.</p>
        </ConfirmDialog>
      </div>
    )
  }
)

export default EmailBodyEditor
