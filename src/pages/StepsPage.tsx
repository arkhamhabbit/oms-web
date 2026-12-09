import * as React from 'react'

import { MilestonesTab } from '@/components/steps/MilestonesTab'
import { SettingsTab } from '@/components/steps/SettingsTab'
import { Button } from '@/components/ui/button'
import { usePermissions } from '@/auth/usePermissions'
import { useBreadcrumb } from '@/layouts/breadcrumb-context'

type Tab = 'settings' | 'milestones'

function StepsPage() {
  useBreadcrumb([{ label: 'Daily step goal' }])
  const { has } = usePermissions()
  const [tab, setTab] = React.useState<Tab>('settings')
  const tabs: { key: Tab; label: string }[] = [
    { key: 'settings', label: 'Goal and earn' },
    { key: 'milestones', label: 'Streak milestones' },
  ]
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Daily step goal</h1>
      <div role="tablist" className="flex gap-1 border-b pb-1">
        {tabs.map((t) => (
          <Button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            size="sm"
            variant={tab === t.key ? 'default' : 'ghost'}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </Button>
        ))}
      </div>
      {tab === 'settings' && <SettingsTab />}
      {tab === 'milestones' && has('steps.read') && <MilestonesTab />}
    </div>
  )
}

export default StepsPage
