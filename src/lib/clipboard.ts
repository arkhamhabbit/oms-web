import { toast } from 'sonner'

/**
 * Puts the exact value on the clipboard. A refusal — no permission, or no clipboard at all on an
 * insecure origin — is said out loud, so the admin selects the text and copies it by hand.
 */
async function copyText(text: string, what: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    toast.error(`Could not copy the ${what.toLowerCase()} — select it and copy by hand.`)
    return false
  }
}

export { copyText }
