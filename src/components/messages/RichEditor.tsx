import * as React from 'react'

/*
 * The one place TinyMCE is used (D14.13). The rest of the console sees only this component's
 * props, so the editor can be replaced, or given a commercial key, without touching a page.
 *
 * Licence: TinyMCE 8 is bundled with the console and used under the GPL-2.0-or-later
 * (`license_key: 'gpl'`); nothing is loaded from an outside service. It is used by the company's
 * own staff only. If the console is ever given to anyone outside the company, the licence must be
 * revisited first.
 */
import tinymce from 'tinymce/tinymce'
import 'tinymce/models/dom/model'
import 'tinymce/themes/silver/theme'
import 'tinymce/icons/default/icons'
import 'tinymce/skins/ui/oxide/skin.js'
import 'tinymce/skins/ui/oxide/content.js'
import 'tinymce/skins/content/default/content.js'
import 'tinymce/plugins/lists/plugin'
import 'tinymce/plugins/link/plugin'
import 'tinymce/plugins/table/plugin'

import type { Editor } from 'tinymce'

export interface RichEditorHandle {
  /** Puts text at the cursor, as typed (no tag is added around it). */
  insertText: (text: string) => void
}

export interface RichEditorProps {
  /** The body as saved; changing it from outside replaces what the editor shows. */
  value: string
  /** Called only when the admin edits in the editor, never for a load. */
  onEdit: (html: string) => void
  disabled?: boolean
  label: string
}

/**
 * What the free editor can be told to keep. It still parses and re-serialises what it shows, so
 * the saved text is only the source of truth in Source mode; this reduces loss, it does not end it.
 */
export const RICH_EDITOR_OPTIONS = {
  license_key: 'gpl',
  promotion: false,
  branding: false,
  menubar: false,
  statusbar: false,
  skin: 'oxide',
  content_css: 'default',
  plugins: 'lists link table',
  toolbar: 'undo redo | bold italic underline | bullist numlist | link table | removeformat',
  // keep Outlook conditional comments and markup inside comments
  allow_conditional_comments: true,
  allow_html_in_comments: true,
  // a fragment's table, cell and inline-style attributes email code leans on
  extended_valid_elements:
    'table[*],tr[*],td[*],th[*],tbody[*],thead[*],tfoot[*],center,font[*],span[*],div[*],p[*],a[*],img[*]',
  // write what is meant, not entities for it; {{ }} and quotes stay as typed
  entity_encoding: 'raw',
  // the sender's own units and urls stay as typed
  convert_urls: false,
  relative_urls: false,
  remove_script_host: false,
  verify_html: false,
  convert_unsafe_embeds: false,
  sandbox_iframes: true,
  // the page, not the editor, owns the unsaved-changes guard
  browser_spellcheck: true,
  content_style:
    'body { font-family: Arial, Helvetica, sans-serif; font-size: 14px; margin: 8px; }',
} as const

const RichEditor = React.forwardRef<RichEditorHandle, RichEditorProps>(function RichEditor(
  { value, onEdit, disabled, label },
  ref
) {
  const host = React.useRef<HTMLTextAreaElement>(null)
  const editor = React.useRef<Editor | null>(null)
  const onEditRef = React.useRef(onEdit)
  const latest = React.useRef(value)
  onEditRef.current = onEdit

  React.useImperativeHandle(ref, () => ({
    insertText: (text) => {
      editor.current?.insertContent(text)
      editor.current?.focus()
    },
  }))

  React.useEffect(() => {
    const element = host.current
    if (!element) {
      return
    }
    let removed = false
    void tinymce
      .init({
        ...RICH_EDITOR_OPTIONS,
        target: element,
        readonly: disabled,
        setup: (instance) => {
          editor.current = instance
          instance.on('init', () => {
            instance.setContent(latest.current)
            instance.undoManager.clear()
            instance.setDirty(false)
          })
          // `input`/`change` are real edits; setContent for a load raises neither with a flag we set
          instance.on('input change undo redo', () => {
            if (instance.isDirty()) {
              const html = instance.getContent()
              latest.current = html
              onEditRef.current(html)
            }
          })
        },
      })
      .then((created) => {
        if (removed) {
          created.forEach((e) => e.remove())
        }
      })
    return () => {
      removed = true
      editor.current?.remove()
      editor.current = null
    }
    // the editor is built once; a different value arrives through the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  React.useEffect(() => {
    latest.current = value
    const instance = editor.current
    if (instance && instance.initialized && instance.getContent() !== value) {
      instance.setContent(value)
      instance.undoManager.clear()
      instance.setDirty(false)
    }
  }, [value])

  React.useEffect(() => {
    editor.current?.mode.set(disabled ? 'readonly' : 'design')
  }, [disabled])

  return <textarea ref={host} aria-label={label} defaultValue={value} className="hidden" />
})

export default RichEditor
