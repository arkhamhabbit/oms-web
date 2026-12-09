import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, unwrap } from '@/api/client'
import type { components } from '@/api/schema.gen'

type Schemas = components['schemas']

export type StepSettings = Schemas['StepSettingsResponse']
export type SettingsVersion = Schemas['SettingsVersionResponse']
export type StepSettingsInput = Schemas['UpdateStepSettingsRequest']
export type Milestone = Schemas['MilestoneResponse']
export type MilestoneAward = Schemas['MilestoneAwardResponse']
export type MilestoneInput = Schemas['MilestoneRequest']
export type AwardStatus = NonNullable<MilestoneAward['status']>

const STEPS = 'steps'

export function useStepSettingsQuery() {
  return useQuery({
    queryKey: [STEPS, 'settings'],
    queryFn: () => unwrap<StepSettings>(api.GET('/api/admin/steps/settings')),
  })
}

export function useStepSettingsVersionsQuery() {
  return useQuery({
    queryKey: [STEPS, 'versions'],
    queryFn: () => unwrap<SettingsVersion[]>(api.GET('/api/admin/steps/settings/versions')),
  })
}

export function useMilestonesQuery() {
  return useQuery({
    queryKey: [STEPS, 'milestones'],
    queryFn: () => unwrap<Milestone[]>(api.GET('/api/admin/steps/milestones')),
  })
}

export function useMilestoneAwardsQuery(
  id: string | undefined,
  params: { page: number; size: number; status?: AwardStatus }
) {
  return useQuery({
    queryKey: [STEPS, 'awards', id, params],
    enabled: !!id,
    queryFn: () =>
      unwrap(
        api.GET('/api/admin/steps/milestones/{id}/awards', {
          params: {
            path: { id: id! },
            query: { status: params.status, pageable: { page: params.page, size: params.size } },
          },
        })
      ),
    placeholderData: (previous) => previous,
  })
}

/** Everything a step write can move: the settings, milestones, a member's days, the audit log, and
 * the rewards that milestones use. */
export function useInvalidateSteps() {
  const queryClient = useQueryClient()
  return React.useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [STEPS] }),
        queryClient.invalidateQueries({ queryKey: ['rewards'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-entries'] }),
      ]),
    [queryClient]
  )
}

export function useSaveStepSettingsMutation() {
  const invalidate = useInvalidateSteps()
  return useMutation({
    mutationFn: (body: StepSettingsInput) =>
      unwrap<StepSettings>(api.PUT('/api/admin/steps/settings', { body })),
    onSettled: invalidate,
  })
}

export function useStepSwitchMutation() {
  const invalidate = useInvalidateSteps()
  return useMutation({
    mutationFn: (body: { enabled: boolean; version: number }) =>
      unwrap<StepSettings>(api.PUT('/api/admin/steps/settings/switch', { body })),
    onSettled: invalidate,
  })
}

export function useSaveMilestoneMutation(existing: Milestone | undefined) {
  const invalidate = useInvalidateSteps()
  return useMutation({
    mutationFn: (body: { dayCount: number; rewardId: string }) =>
      existing
        ? unwrap<Milestone>(
            api.PUT('/api/admin/steps/milestones/{id}', {
              params: { path: { id: existing.id! } },
              body: { ...body, version: existing.version! },
            })
          )
        : unwrap<Milestone>(api.POST('/api/admin/steps/milestones', { body })),
    onSettled: invalidate,
  })
}

export function useRemoveMilestoneMutation() {
  const invalidate = useInvalidateSteps()
  return useMutation({
    mutationFn: (m: Milestone) =>
      unwrap<Milestone>(
        api.DELETE('/api/admin/steps/milestones/{id}', {
          params: { path: { id: m.id! }, query: { version: m.version! } },
        })
      ),
    onSettled: invalidate,
  })
}
