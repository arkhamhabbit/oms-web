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
    mutationFn: (body: { dayCount: number; rewardId: string; name?: string | null }) =>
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

// ---- A member's steps ---------------------------------------------------------------------

export type StepDay = Schemas['StepDayResponse']
export type StepReading = Schemas['StepReadingResponse']
export type StepStatus = Schemas['StepStatusResponse']
export type StepConnectionEvent = Schemas['StepConnectionEventResponse']
export type StepCorrection = Schemas['StepCorrectionResponse']
export type StepCorrectionResult = Schemas['StepCorrectionResult']
export type SimulatedReadingResult = Schemas['SimulatedReadingResponse']
export type SimulatedReadingInput = Schemas['SimulatedReadingRequest']

export function useMemberStepStatusQuery(userId: string) {
  return useQuery({
    queryKey: [STEPS, 'member', userId, 'status'],
    queryFn: () =>
      unwrap<StepStatus>(
        api.GET('/api/admin/users/{userId}/step-status', { params: { path: { userId } } })
      ),
  })
}

export function useMemberStepDaysQuery(userId: string, from: string, to: string) {
  return useQuery({
    queryKey: [STEPS, 'member', userId, 'days', from, to],
    queryFn: () =>
      unwrap(
        api.GET('/api/admin/users/{userId}/step-days', {
          params: { path: { userId }, query: { from, to, pageable: { page: 0, size: 100 } } },
        })
      ),
  })
}

/** Readings for the days between `from` and `to`; without them, the newest 500 of all. */
export function useMemberStepReadingsQuery(
  userId: string,
  from?: string,
  to?: string,
  enabled = true
) {
  return useQuery({
    queryKey: [STEPS, 'member', userId, 'readings', from ?? null, to ?? null],
    enabled,
    queryFn: () =>
      unwrap<StepReading[]>(
        api.GET('/api/admin/users/{userId}/step-readings', {
          params: { path: { userId }, query: { from, to } },
        })
      ),
  })
}

export function useMemberStepMilestonesQuery(userId: string) {
  return useQuery({
    queryKey: [STEPS, 'member', userId, 'milestones'],
    queryFn: () =>
      unwrap<MilestoneAward[]>(
        api.GET('/api/admin/users/{userId}/step-milestones', { params: { path: { userId } } })
      ),
  })
}

export function useMemberStepCorrectionsQuery(userId: string, page: number, size: number) {
  return useQuery({
    queryKey: [STEPS, 'member', userId, 'corrections', page, size],
    queryFn: () =>
      unwrap(
        api.GET('/api/admin/users/{userId}/step-corrections', {
          params: { path: { userId }, query: { pageable: { page, size } } },
        })
      ),
    placeholderData: (previous) => previous,
  })
}

export function useStepCorrectionMutation(userId: string) {
  const invalidate = useInvalidateSteps()
  return useMutation({
    mutationFn: ({
      date,
      action,
      reason,
    }: {
      date: string
      action: 'add' | 'remove'
      reason: string
    }) => {
      const options = { params: { path: { userId, date } }, body: { reason } }
      return unwrap<StepCorrectionResult>(
        action === 'add'
          ? api.POST('/api/admin/users/{userId}/step-days/{date}/add', options)
          : api.POST('/api/admin/users/{userId}/step-days/{date}/remove', options)
      )
    },
    onSettled: invalidate,
  })
}

export function useDisconnectStepsMutation(userId: string) {
  const invalidate = useInvalidateSteps()
  return useMutation({
    mutationFn: (reason: string) =>
      unwrap<StepStatus>(
        api.POST('/api/admin/users/{userId}/step-connection/disconnect', {
          params: { path: { userId } },
          body: { reason },
        })
      ),
    onSettled: invalidate,
  })
}

export function useSimulatedReadingMutation() {
  const invalidate = useInvalidateSteps()
  return useMutation({
    mutationFn: (body: SimulatedReadingInput) =>
      unwrap<SimulatedReadingResult>(api.POST('/api/admin/steps/simulated-readings', { body })),
    onSettled: invalidate,
  })
}
