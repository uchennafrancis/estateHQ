import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { prepareImage } from '../lib/image';
import { api, ApiError, putFile } from './client';
import type {
  Alert,
  AuditEntry,
  Lease,
  MonthTotal,
  Page,
  PhotoChecklist,
  Portfolio,
  Receipt,
  Session,
  Thread,
  ThreadSummary,
  User
} from './types';

export const SESSION_KEY = ['session'];
const INBOX_REFRESH_MS = 20_000;

/** null means signed out, which is a normal state rather than an error. */
export const useSession = () =>
  useQuery({
    queryKey: SESSION_KEY,
    queryFn: () =>
      api<Session>('/auth/me').catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }),
    staleTime: Infinity
  });

export const usePortfolio = () =>
  useQuery({ queryKey: ['portfolio'], queryFn: () => api<Portfolio>('/properties') });

export const useLeases = (includeEnded: boolean) =>
  useQuery({
    queryKey: ['leases', includeEnded],
    queryFn: () => api<Lease[]>(`/leases?include_ended=${includeEnded}`),
    placeholderData: keepPreviousData
  });

export const useReceipts = (limit: number) =>
  useQuery({
    queryKey: ['receipts', limit],
    queryFn: () => api<Page<Receipt>>(`/billing/receipts?limit=${limit}`),
    placeholderData: keepPreviousData
  });

export const useTrend = () =>
  useQuery({ queryKey: ['trend'], queryFn: () => api<MonthTotal[]>('/billing/trend') });

export const useAlerts = () =>
  useQuery({ queryKey: ['alerts'], queryFn: () => api<Alert[]>('/alerts') });

export const usePhotos = (unitId: string | undefined) =>
  useQuery({
    queryKey: ['photos', unitId],
    queryFn: () => api<PhotoChecklist>(`/photos/${unitId}`),
    enabled: Boolean(unitId)
  });

export const useThreads = () =>
  useQuery({
    queryKey: ['threads'],
    queryFn: () => api<ThreadSummary[]>('/inbox'),
    refetchInterval: INBOX_REFRESH_MS
  });

export const useThread = (unitId: string | undefined) =>
  useQuery({
    queryKey: ['thread', unitId],
    queryFn: () => api<Thread>(`/inbox/${unitId}`),
    enabled: Boolean(unitId),
    refetchInterval: INBOX_REFRESH_MS
  });

export const useAudit = (limit: number) =>
  useQuery({
    queryKey: ['audit', limit],
    queryFn: () => api<Page<AuditEntry>>(`/audit?limit=${limit}`),
    placeholderData: keepPreviousData
  });

export const useUsers = (role?: 'officer' | 'owner') =>
  useQuery({
    queryKey: ['users', role ?? 'all'],
    queryFn: () => api<User[]>(role ? `/users?role=${role}` : '/users')
  });

/** One write touches balances, alerts, KPIs and the audit trail, so refresh all of them. */
export function useWrite<Input, Output>(send: (input: Input) => Promise<Output>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () =>
      client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== SESSION_KEY[0] })
  });
}

interface Ticket {
  url: string;
  headers: Record<string, string>;
  upload_token: string;
}

export interface PhotoUpload {
  roomId: string;
  file: File;
  note: string;
}

export const uploadPhoto = async ({ roomId, file, note }: PhotoUpload): Promise<PhotoChecklist> => {
  const image = await prepareImage(file);
  const ticket = await api<Ticket>(`/photos/${roomId}/presign`, 'POST', {
    content_type: image.type,
    size: image.size
  });
  await putFile(ticket.url, ticket.headers, image);
  return api<PhotoChecklist>(`/photos/${roomId}/confirm`, 'PATCH', {
    upload_token: ticket.upload_token,
    inspector_note: note || null
  });
};

/** Clears every cached record, so the next person on this device sees nothing of the last. */
export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('/auth/logout', 'POST'),
    onSuccess: () => {
      client.clear();
      window.location.assign('/');
    }
  });
}

/** Drops the last person's records, then swaps in the new session. */
export function useSignedIn() {
  const client = useQueryClient();
  return async () => {
    const session = await api<Session>('/auth/me');
    client.removeQueries({ predicate: (query) => query.queryKey[0] !== SESSION_KEY[0] });
    client.setQueryData(SESSION_KEY, session);
  };
}
