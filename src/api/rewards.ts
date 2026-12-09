import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, unwrap } from '@/api/client'
import type { components } from '@/api/schema.gen'

type Schemas = components['schemas']

export type Reward = Schemas['RewardResponse']
export type RewardInput = Schemas['RewardRequest']
export type MemberReward = Schemas['MemberRewardResponse']
export type GrantBatch = Schemas['GrantBatchResponse']
export type RewardKind = RewardInput['kind']
export type RewardDistribution = RewardInput['distribution']
export type RewardStatus = NonNullable<Reward['status']>
export type MemberRewardStatus = NonNullable<MemberReward['status']>

const REWARDS = 'rewards'
export const BATCH_POLL_MS = 2000

export interface RewardListParams {
  page: number
  size: number
  status?: RewardStatus
  kind?: RewardKind
  distribution?: RewardDistribution
  search?: string
}

export function useRewardsQuery(params: RewardListParams, enabled = true) {
  const { page, size, ...filters } = params
  return useQuery({
    queryKey: [REWARDS, 'list', params],
    enabled,
    queryFn: () =>
      unwrap(
        api.GET('/api/admin/rewards', {
          params: {
            query: {
              pageable: { page, size },
              status: filters.status,
              kind: filters.kind,
              distribution: filters.distribution,
              search: filters.search || undefined,
            },
          },
        })
      ),
    placeholderData: (previous) => previous,
  })
}

export function useRewardQuery(id: string | undefined) {
  return useQuery({
    queryKey: [REWARDS, 'detail', id],
    enabled: !!id,
    queryFn: () => unwrap(api.GET('/api/admin/rewards/{id}', { params: { path: { id: id! } } })),
  })
}

export function useRewardHoldersQuery(
  id: string,
  params: { page: number; size: number; status?: MemberRewardStatus }
) {
  return useQuery({
    queryKey: [REWARDS, 'holders', id, params],
    queryFn: () =>
      unwrap(
        api.GET('/api/admin/rewards/{id}/holders', {
          params: {
            path: { id },
            query: { pageable: { page: params.page, size: params.size }, status: params.status },
          },
        })
      ),
    placeholderData: (previous) => previous,
  })
}

export function useMemberRewardsQuery(userId: string, page: number, size: number) {
  return useQuery({
    queryKey: [REWARDS, 'member', userId, page, size],
    queryFn: () =>
      unwrap(
        api.GET('/api/admin/users/{userId}/rewards', {
          params: { path: { userId }, query: { pageable: { page, size } } },
        })
      ),
    placeholderData: (previous) => previous,
  })
}

/** A reward's whole history — its own changes, every grant and revocation, and tier batches. */
export function useRewardHistoryQuery(id: string, page: number, size: number, enabled = true) {
  return useQuery({
    queryKey: [REWARDS, 'history', id, page, size],
    enabled,
    queryFn: () =>
      unwrap(
        api.GET('/api/admin/rewards/{id}/history', {
          params: { path: { id }, query: { pageable: { page, size } } },
        })
      ),
    placeholderData: (previous) => previous,
  })
}

/** A reward's tier grants, newest first; read again every two seconds while one is running. */
export function useGrantBatchesQuery(rewardId: string) {
  return useQuery({
    queryKey: [REWARDS, 'batches', rewardId],
    queryFn: () =>
      unwrap(
        api.GET('/api/admin/reward-grant-batches', {
          params: { query: { rewardId, pageable: { page: 0, size: 20 } } },
        })
      ),
    refetchInterval: (query) =>
      query.state.data?.content?.some((b) => b.status === 'RUNNING') ? BATCH_POLL_MS : false,
  })
}

/** Everything a write can move: rewards, their holders and counts, and the audit log. */
export function useInvalidateRewards() {
  const queryClient = useQueryClient()
  return React.useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [REWARDS] }),
        queryClient.invalidateQueries({ queryKey: ['audit-entries'] }),
      ]),
    [queryClient]
  )
}

export function useSaveRewardMutation(existing: Reward | undefined) {
  const invalidate = useInvalidateRewards()
  return useMutation({
    mutationFn: (body: RewardInput) =>
      existing
        ? unwrap<Reward>(
            api.PUT('/api/admin/rewards/{id}', {
              params: { path: { id: existing.id! } },
              body: { ...body, version: existing.version! },
            })
          )
        : unwrap<Reward>(api.POST('/api/admin/rewards', { body })),
    onSuccess: invalidate,
  })
}

export function useRewardActionMutation(id: string) {
  const invalidate = useInvalidateRewards()
  return useMutation({
    mutationFn: ({ action, version }: { action: 'activate' | 'end'; version: number }) => {
      const options = { params: { path: { id } }, body: { version } }
      return unwrap<Reward>(
        action === 'activate'
          ? api.POST('/api/admin/rewards/{id}/activate', options)
          : api.POST('/api/admin/rewards/{id}/end', options)
      )
    },
    onSettled: invalidate,
  })
}

export function useDuplicateRewardMutation() {
  const invalidate = useInvalidateRewards()
  return useMutation({
    mutationFn: (id: string) =>
      unwrap<Reward>(api.POST('/api/admin/rewards/{id}/duplicate', { params: { path: { id } } })),
    onSuccess: invalidate,
  })
}

export function useGrantToMemberMutation() {
  const invalidate = useInvalidateRewards()
  return useMutation({
    mutationFn: ({ rewardId, userId, note }: { rewardId: string; userId: string; note: string }) =>
      unwrap<MemberReward>(
        api.POST('/api/admin/rewards/{id}/grants', {
          params: { path: { id: rewardId } },
          body: { userId, note: note.trim() || undefined },
        })
      ),
    onSuccess: invalidate,
  })
}

export function useGrantToTierMutation(rewardId: string) {
  const invalidate = useInvalidateRewards()
  return useMutation({
    mutationFn: ({ tierCode, note }: { tierCode: string; note: string }) =>
      unwrap<GrantBatch>(
        api.POST('/api/admin/rewards/{id}/tier-grants', {
          params: { path: { id: rewardId } },
          body: { tierCode, note: note.trim() || undefined },
        })
      ),
    onSuccess: invalidate,
  })
}

export function useRevokeMemberRewardMutation() {
  const invalidate = useInvalidateRewards()
  return useMutation({
    mutationFn: ({ id, reason, version }: { id: string; reason: string; version: number }) =>
      unwrap<MemberReward>(
        api.POST('/api/admin/member-rewards/{id}/revoke', {
          params: { path: { id } },
          body: { reason, version },
        })
      ),
    onSuccess: invalidate,
  })
}
