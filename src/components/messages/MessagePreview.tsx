import * as React from 'react'

import { Segmented } from '@/components/messages/Segmented'
import type { MessagePreview as Preview } from '@/lib/messages'

export const OUTSIDE_IMAGES_NOTE =
  'Images from outside this console and the media library are not shown in this preview; an email app shows them.'

type View = 'phone' | 'desktop' | 'text'

/** An email as it will arrive, in a frame that can run nothing and touch nothing of the console. */
export function EmailPreview({
  preview,
  pending,
}: {
  preview: Preview | undefined
  pending?: boolean
}) {
  const [view, setView] = React.useState<View>('phone')
  return (
    <div className="flex flex-col gap-2">
      <Segmented
        label="Preview"
        value={view}
        onChange={setView}
        options={[
          { value: 'phone', label: 'Phone' },
          { value: 'desktop', label: 'Desktop' },
          { value: 'text', label: 'Plain text' },
        ]}
      />
      {!preview ? (
        <p className="text-sm text-muted-foreground">
          {pending ? 'Preparing the preview…' : 'The preview appears when the words are valid.'}
        </p>
      ) : (
        <>
          <p className="text-sm">
            <span className="text-muted-foreground">Subject: </span>
            <span className="font-medium">{preview.subject}</span>
          </p>
          {preview.warnings?.length ? (
            <ul aria-label="Preview warnings" className="text-sm text-amber-700">
              {preview.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          ) : null}
          {view === 'text' ? (
            <pre
              aria-label="Plain-text version"
              className="max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-md border bg-muted p-3 text-xs"
            >
              {preview.text}
            </pre>
          ) : (
            <div className="overflow-auto rounded-md border bg-muted p-2">
              {/* sandbox with no tokens: no scripts, no forms, no same-origin, no top navigation */}
              <iframe
                title={
                  view === 'phone' ? 'Email preview, phone width' : 'Email preview, desktop width'
                }
                sandbox=""
                srcDoc={preview.html ?? ''}
                style={{ width: view === 'phone' ? 375 : 720, height: 520, background: 'white' }}
                className="mx-auto block max-w-full border-0"
              />
            </div>
          )}
          <p className="text-xs text-muted-foreground">{OUTSIDE_IMAGES_NOTE}</p>
        </>
      )}
    </div>
  )
}

/** A push as a lock screen shows it. */
export function PushPreview({ preview }: { preview: Preview | undefined }) {
  return (
    <div className="rounded-2xl bg-slate-800 p-4 text-white" aria-label="Lock screen preview">
      <div className="rounded-xl bg-white/15 p-3 backdrop-blur">
        <p className="text-xs opacity-70">habbit.health · now</p>
        <p className="font-semibold">{preview?.title ?? '—'}</p>
        <p className="text-sm">{preview?.body ?? ''}</p>
      </div>
    </div>
  )
}
