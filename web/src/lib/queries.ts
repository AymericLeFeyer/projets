// Données de l'appli : lectures et écritures (react-query).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Item, Project, ProjectSummary, SyncState } from '@shared/types';
import { api } from './api';

export const useProjects = () => useQuery({ queryKey: ['projects'], queryFn: () => api<ProjectSummary[]>('/api/projects'), refetchInterval: 60_000 });
export const useProject = (id: string) =>
  useQuery({ queryKey: ['project', id], queryFn: () => api<{ project: Project; items: Item[] }>(`/api/projects/${encodeURIComponent(id)}`), refetchInterval: 60_000 });
export const useOpenTasks = () => useQuery({ queryKey: ['items', 'open'], queryFn: () => api<Item[]>('/api/items?status=open&kind=tache'), refetchInterval: 60_000 });
/** Tâches et stories ouvertes de tous les projets (la vue d'ensemble). */
export const useOpenItems = () => useQuery({ queryKey: ['items', 'open', 'all'], queryFn: () => api<Item[]>('/api/items?status=open'), refetchInterval: 60_000 });
export const useSync = () => useQuery({ queryKey: ['sync'], queryFn: () => api<SyncState>('/api/sync'), refetchInterval: 30_000 });

function useRefresh() {
  const qc = useQueryClient();
  return () => {
    for (const key of ['projects', 'project', 'items', 'sync']) void qc.invalidateQueries({ queryKey: [key] });
  };
}

export type NewItem = Partial<Item> & { projectId: string; title: string };

export function useItemActions() {
  const refresh = useRefresh();
  const onError = (e: Error) => toast.error(e.message);
  const create = useMutation({ mutationFn: (i: NewItem) => api<Item>('/api/items', 'POST', i), onSuccess: refresh, onError });
  const update = useMutation({ mutationFn: ({ id, ...patch }: Partial<Item> & { id: string }) => api<Item>(`/api/items/${id}`, 'PATCH', patch), onSuccess: refresh, onError });
  const remove = useMutation({ mutationFn: (id: string) => api(`/api/items/${id}`, 'DELETE'), onSuccess: refresh, onError });
  const comment = useMutation({ mutationFn: ({ id, ...c }: { id: string; text: string; status?: Item['status'] }) => api<Item>(`/api/items/${id}/comments`, 'POST', c), onSuccess: refresh, onError });
  return { create, update, remove, comment };
}

export function useProjectActions() {
  const refresh = useRefresh();
  const onError = (e: Error) => toast.error(e.message);
  const create = useMutation({ mutationFn: (p: Partial<Project> & { name: string }) => api<Project>('/api/projects', 'POST', p), onSuccess: refresh, onError });
  const update = useMutation({ mutationFn: ({ id, ...patch }: Partial<Project> & { id: string }) => api<Project>(`/api/projects/${id}`, 'PATCH', patch), onSuccess: refresh, onError });
  const setIcon = useMutation({ mutationFn: ({ id, image }: { id: string; image: string }) => api<Project>(`/api/projects/${id}/icon`, 'PUT', { image }), onSuccess: refresh, onError });
  const removeIcon = useMutation({ mutationFn: (id: string) => api<Project>(`/api/projects/${id}/icon`, 'DELETE'), onSuccess: refresh, onError });
  return { create, update, setIcon, removeIcon };
}

/** « Lancer » : le Chef de projet du QG prend le projet, la story ou la tâche ; la suite se lit dans le QG. */
export function useLaunch() {
  return useMutation({
    mutationFn: (l: { projectId: string; itemId?: string }) => api<{ sent: true; text: string }>('/api/launch', 'POST', l),
    onSuccess: () => toast.success('Le Chef de projet a la demande : il la confie au Développeur', {
      description: 'L’échange se suit dans le QG ; les tâches passeront « à valider » ou « à vérifier ».',
      action: { label: 'Ouvrir le QG', onClick: () => window.open('https://qg.lefeyer.fr', '_blank', 'noopener') },
    }),
    onError: (e: Error) => toast.error(e.message),
  });
}
