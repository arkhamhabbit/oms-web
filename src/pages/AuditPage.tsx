import * as React from 'react'
import { useSearchParams } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AuditList } from '@/components/audit/AuditList'
import { useBreadcrumb } from '@/layouts/breadcrumb-context'
import type { AuditAction, AuditEntityType } from '@/api/audit'
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from '@/api/enums.gen'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { domainLabel, titleCaseCode } from '@/lib/labels'
import { isUuid } from '@/lib/orders'

const NOT_A_UUID = 'Enter a UUID'

/** The log's actions grouped by the domain they belong to, in the order the domains first appear. */
const ACTION_GROUPS: { domain: string; actions: AuditAction[] }[] = (() => {
  const groups = new Map<string, AuditAction[]>()
  for (const action of AUDIT_ACTIONS) {
    const domain = domainLabel(action)
    groups.set(domain, [...(groups.get(domain) ?? []), action])
  }
  return [...groups.entries()]
    .map(([domain, actions]) => ({ domain, actions }))
    .sort((a, b) => a.domain.localeCompare(b.domain))
})()

interface Filters {
  entityType: AuditEntityType | ''
  entityId: string
  actorId: string
  action: AuditAction | ''
  from: string
  to: string
}

const emptyFilters: Filters = {
  entityType: '',
  entityId: '',
  actorId: '',
  action: '',
  from: '',
  to: '',
}

/** `datetime-local` gives a wall-clock value with no zone; it is read as IST (the console's zone) and sent as a UTC instant. */
function toInstant(local: string): string | undefined {
  if (!local) {
    return undefined
  }
  const date = new Date(`${local.length === 16 ? `${local}:00` : local}+05:30`)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function AuditPage() {
  useBreadcrumb([{ label: 'Audit' }])

  // A link from another page (History) arrives with the entity type already chosen.
  const [searchParams] = useSearchParams()
  const linkedType = searchParams.get('entityType')
  const initialFilters: Filters = {
    ...emptyFilters,
    entityType: (AUDIT_ENTITY_TYPES as readonly string[]).includes(linkedType ?? '')
      ? (linkedType as AuditEntityType)
      : '',
  }
  const [draft, setDraft] = React.useState<Filters>(initialFilters)
  const [applied, setApplied] = React.useState<Filters>(initialFilters)

  function set<K extends keyof Filters>(key: K, value: string) {
    setDraft((prev) => ({ ...prev, [key]: value }))
  }
  // An id the server cannot read is refused here, beside the box, rather than sent for a 400.
  const [idErrors, setIdErrors] = React.useState<{ entityId?: string; actorId?: string }>({})

  function apply(event: React.FormEvent) {
    event.preventDefault()
    const errors = {
      entityId: draft.entityId.trim() && !isUuid(draft.entityId) ? NOT_A_UUID : undefined,
      actorId: draft.actorId.trim() && !isUuid(draft.actorId) ? NOT_A_UUID : undefined,
    }
    setIdErrors(errors)
    if (errors.entityId || errors.actorId) {
      return
    }
    setApplied(draft)
  }
  function clear() {
    setDraft(emptyFilters)
    setApplied(emptyFilters)
    setIdErrors({})
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={apply} className="grid gap-3 rounded-md border p-3 md:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="audit-entity-type">Entity type</Label>
          <Select
            value={draft.entityType || 'ALL'}
            onValueChange={(v) => set('entityType', v === 'ALL' ? '' : (v as AuditEntityType))}
          >
            <SelectTrigger id="audit-entity-type" aria-label="Entity type">
              <SelectValue placeholder="All entity types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All entity types</SelectItem>
              {AUDIT_ENTITY_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {titleCaseCode(t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="audit-entity-id">Entity ID</Label>
          <Input
            id="audit-entity-id"
            placeholder="UUID"
            value={draft.entityId}
            onChange={(e) => set('entityId', e.target.value)}
            aria-invalid={idErrors.entityId ? true : undefined}
            aria-describedby="audit-entity-id-error"
          />
          {idErrors.entityId && (
            <p id="audit-entity-id-error" className="text-sm text-destructive">
              {idErrors.entityId}
            </p>
          )}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="audit-actor">Actor ID</Label>
          <Input
            id="audit-actor"
            placeholder="Team member UUID"
            value={draft.actorId}
            onChange={(e) => set('actorId', e.target.value)}
            aria-invalid={idErrors.actorId ? true : undefined}
            aria-describedby="audit-actor-error"
          />
          {idErrors.actorId && (
            <p id="audit-actor-error" className="text-sm text-destructive">
              {idErrors.actorId}
            </p>
          )}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="audit-action">Action</Label>
          <Select
            value={draft.action || 'ALL'}
            onValueChange={(v) => set('action', v === 'ALL' ? '' : (v as AuditAction))}
          >
            <SelectTrigger id="audit-action" aria-label="Action">
              <SelectValue placeholder="All actions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All actions</SelectItem>
              {ACTION_GROUPS.map((group) => (
                <SelectGroup key={group.domain}>
                  <SelectLabel>{group.domain}</SelectLabel>
                  {group.actions.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="audit-from">From (inclusive)</Label>
          <Input
            id="audit-from"
            type="datetime-local"
            value={draft.from}
            onChange={(e) => set('from', e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="audit-to">To (exclusive)</Label>
          <Input
            id="audit-to"
            type="datetime-local"
            value={draft.to}
            onChange={(e) => set('to', e.target.value)}
          />
        </div>
        <div className="flex gap-2 md:col-span-3">
          <Button type="submit">Apply filters</Button>
          <Button type="button" variant="outline" onClick={clear}>
            Clear
          </Button>
          <span className="self-center text-xs text-muted-foreground">
            Times are in India Standard Time. The log is read-only.
          </span>
        </div>
      </form>

      <AuditList
        key={JSON.stringify(applied)}
        filters={{
          entityType: applied.entityType || undefined,
          entityId: applied.entityId.trim(),
          actorId: applied.actorId.trim(),
          action: applied.action || undefined,
          from: toInstant(applied.from),
          to: toInstant(applied.to),
        }}
      />
    </div>
  )
}

export default AuditPage
