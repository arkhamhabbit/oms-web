import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, unwrap } from '@/api/client'
import type {
  NotificationSettings,
  NotificationSettingsRequest,
  NotificationStatus,
} from '@/lib/notifications'

const KEY = 'notifications'

export function useNotificationSettingsQuery() {
  return useQuery({
    queryKey: [KEY, 'settings'],
    // a stale copy would carry a stale version into the next save
    staleTime: 0,
    queryFn: () => unwrap<NotificationSettings>(api.GET('/api/admin/notifications/settings')),
  })
}

export function useUpdateNotificationSettingsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: NotificationSettingsRequest) =>
      unwrap<NotificationSettings>(api.PUT('/api/admin/notifications/settings', { body })),
    onSuccess: (saved) => {
      queryClient.setQueryData([KEY, 'settings'], saved)
      return queryClient.invalidateQueries({ queryKey: ['audit-entries'] })
    },
  })
}

export function useMemberNotificationStatusQuery(userId: string) {
  return useQuery({
    queryKey: [KEY, 'status', userId],
    queryFn: () =>
      unwrap<NotificationStatus>(
        api.GET('/api/admin/users/{userId}/notification-status', {
          params: { path: { userId } },
        })
      ),
  })
}

export function useMemberNotificationsQuery(userId: string, page: number, size: number) {
  return useQuery({
    queryKey: [KEY, 'list', userId, page, size],
    queryFn: () =>
      unwrap(
        api.GET('/api/admin/users/{userId}/notifications', {
          params: { path: { userId }, query: { pageable: { page, size } } },
        })
      ),
    placeholderData: (previous) => previous,
  })
}
