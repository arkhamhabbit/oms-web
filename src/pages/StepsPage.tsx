import { SettingsTab } from '@/components/steps/SettingsTab'
import { useBreadcrumb } from '@/layouts/breadcrumb-context'

function StepsPage() {
  useBreadcrumb([{ label: 'Daily step goal' }])
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Daily step goal</h1>
      <SettingsTab />
    </div>
  )
}

export default StepsPage
