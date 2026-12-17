// L'état de la liaison avec Todo, en une pastille.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { StatusDot } from 'vibe-design';
import type { SyncState } from '@shared/types';
import { api } from '@/lib/api';
import { useSync } from '@/lib/queries';

export function SyncChip() {
  const { data } = useSync();
  const qc = useQueryClient();
  const now = useMutation({
    mutationFn: () => api<SyncState>('/api/sync', 'POST'),
    onSuccess: () => { for (const k of ['sync', 'projects', 'project', 'items']) void qc.invalidateQueries({ queryKey: [k] }); },
  });
  const ok = data?.ok !== false;
  return (
    <button type="button" className="btn" onClick={() => now.mutate()} title={data?.error ?? 'Relire Todo maintenant'}>
      <StatusDot tone={!data ? 'none' : ok ? 'good' : 'bad'} />
      {ok ? 'Todo relié' : 'Todo injoignable'}
      <RefreshCw size={12} className={now.isPending ? 'animate-spin' : ''} />
    </button>
  );
}
