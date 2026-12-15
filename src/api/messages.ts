import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, unwrap } from '@/api/client'
import type {
  EmailLayout,
  EmailLayoutRequest,
  MemberEmail,
  Message,
  MessageKey,
  MessagePreview,
  MessageSummary,
  Revision,
  TestSendResult,
} from '@/lib/messages'

const KEY = 'messages'

function path({ channel, type }: MessageKey) {
  return { channel, type }
}

export function useMessagesQuery(enabled = true) {
  return useQuery({
    enabled,
    queryKey: [KEY, 'list'],
    staleTime: 0,
    queryFn: () => unwrap<MessageSummary[]>(api.GET('/api/admin/messages')),
  })
}

/** The current words of each push type, for the Notifications page (the list carries none). */
export function usePushWordingQueries(types: string[], enabled = true) {
  return useQueries({
    queries: types.map((type) => ({
      enabled,
      queryKey: [KEY, 'one', 'PUSH', type],
      staleTime: 0,
      queryFn: () =>
        unwrap<Message>(
          api.GET('/api/admin/messages/{channel}/{type}', {
            params: { path: { channel: 'PUSH', type } },
          })
        ),
    })),
  })
}

export function useMessageQuery(key: MessageKey) {
  return useQuery({
    queryKey: [KEY, 'one', key.channel, key.type],
    // a stale copy would carry a stale version into the next save
    staleTime: 0,
    queryFn: () =>
      unwrap<Message>(
        api.GET('/api/admin/messages/{channel}/{type}', { params: { path: path(key) } })
      ),
  })
}

function useAfterWrite(key: MessageKey) {
  const queryClient = useQueryClient()
  return (saved?: Message) => {
    if (saved) {
      queryClient.setQueryData([KEY, 'one', key.channel, key.type], saved)
    }
    void queryClient.invalidateQueries({ queryKey: [KEY, 'list'] })
    void queryClient.invalidateQueries({ queryKey: [KEY, 'revisions', key.channel, key.type] })
    void queryClient.invalidateQueries({ queryKey: ['audit-entries'] })
    // the Notifications page reads push wording from here
    void queryClient.invalidateQueries({ queryKey: ['notifications'] })
  }
}

export function useSaveMessageMutation(key: MessageKey) {
  const after = useAfterWrite(key)
  return useMutation({
    mutationFn: (body: { title: string; body: string; version: number }) =>
      unwrap<Message>(
        api.PUT('/api/admin/messages/{channel}/{type}', { params: { path: path(key) }, body })
      ),
    onSuccess: after,
  })
}

export function useSwitchMessageMutation(key: MessageKey) {
  const after = useAfterWrite(key)
  return useMutation({
    mutationFn: (body: { enabled: boolean; version: number }) =>
      unwrap<Message>(
        api.PUT('/api/admin/messages/{channel}/{type}/switch', {
          params: { path: path(key) },
          body,
        })
      ),
    onSuccess: after,
  })
}

export function useRestoreRevisionMutation(key: MessageKey) {
  const after = useAfterWrite(key)
  return useMutation({
    mutationFn: ({ revision, version }: { revision: number; version: number }) =>
      unwrap<Message>(
        api.POST('/api/admin/messages/{channel}/{type}/revisions/{revision}/restore', {
          params: { path: { ...path(key), revision } },
          body: { version },
        })
      ),
    onSuccess: after,
  })
}

export function useRestoreOriginalMutation(key: MessageKey) {
  const after = useAfterWrite(key)
  return useMutation({
    mutationFn: (version: number) =>
      unwrap<Message>(
        api.POST('/api/admin/messages/{channel}/{type}/restore-original', {
          params: { path: path(key) },
          body: { version },
        })
      ),
    onSuccess: after,
  })
}

export function usePreviewMutation(key: MessageKey) {
  return useMutation({
    mutationFn: (body: { title: string; body: string }) =>
      unwrap<MessagePreview>(
        api.POST('/api/admin/messages/{channel}/{type}/preview', {
          params: { path: path(key) },
          body,
        })
      ),
  })
}

export function useTestSendMutation(key: MessageKey) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: { title: string; body: string }) =>
      unwrap<TestSendResult>(
        api.POST('/api/admin/messages/{channel}/{type}/test-send', {
          params: { path: path(key) },
          body,
        })
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['audit-entries'] }),
  })
}

export function useRevisionsQuery(key: MessageKey, enabled = true) {
  return useQuery({
    queryKey: [KEY, 'revisions', key.channel, key.type],
    staleTime: 0,
    enabled,
    queryFn: () =>
      unwrap<Revision[]>(
        api.GET('/api/admin/messages/{channel}/{type}/revisions', { params: { path: path(key) } })
      ),
  })
}

export function useRevisionQuery(key: MessageKey, revision: number | undefined) {
  return useQuery({
    queryKey: [KEY, 'revision', key.channel, key.type, revision],
    enabled: revision !== undefined,
    queryFn: () =>
      unwrap<Revision>(
        api.GET('/api/admin/messages/{channel}/{type}/revisions/{revision}', {
          params: { path: { ...path(key), revision: revision! } },
        })
      ),
  })
}

export function useEmailLayoutQuery() {
  return useQuery({
    queryKey: [KEY, 'layout'],
    staleTime: 0,
    queryFn: () => unwrap<EmailLayout>(api.GET('/api/admin/messages/email-layout')),
  })
}

export function useUpdateEmailLayoutMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: EmailLayoutRequest) =>
      unwrap<EmailLayout>(api.PUT('/api/admin/messages/email-layout', { body })),
    onSuccess: (saved) => {
      queryClient.setQueryData([KEY, 'layout'], saved)
      return queryClient.invalidateQueries({ queryKey: ['audit-entries'] })
    },
  })
}

export function useMemberEmailsQuery(userId: string, page: number, size: number) {
  return useQuery({
    queryKey: [KEY, 'member-emails', userId, page, size],
    queryFn: () =>
      unwrap(
        api.GET('/api/admin/users/{userId}/emails', {
          params: { path: { userId }, query: { pageable: { page, size } } },
        })
      ),
    placeholderData: (previous) => previous,
  })
}

export type { MemberEmail }
