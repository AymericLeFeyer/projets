// La liaison avec Todo : une tâche datée vit aussi dans Todo (même titre, notes, date, tag du projet, lien vers sa fiche),
// et ce qui se passe dans Todo revient ici (cochée, décalée, renommée). Sans date, la tâche reste seulement ici.
// Todo reconnaît nos tâches à leur externalId « projets:<id> » : recréer ne fait jamais de doublon.
import { NO_SYNC, PUBLIC_URL, TODO_API_KEY, TODO_URL } from './config.ts';
import { getProject, listItems, saveItem } from './db.ts';
import type { Item, SyncState } from '../shared/types.ts';

interface TodoTask { id: string; title: string; notes: string | null; dueDate: string | null; completedAt: string | null; externalId: string | null }

export const state: SyncState = { ok: true, at: null, error: null };
const PREFIX = 'projets:';

async function todo<T>(method: string, path: string, body?: unknown): Promise<T | null> {
  const res = await fetch(`${TODO_URL}${path}`, {
    method,
    headers: { ...(TODO_API_KEY ? { 'x-api-key': TODO_API_KEY } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Todo ${method} ${path} : ${res.status} ${(await res.text()).slice(0, 160)}`);
  return res.status === 204 ? null : (await res.json()) as T;
}

const fail = (e: unknown) => { state.ok = false; state.error = (e as Error).message; state.at = new Date().toISOString(); };
const fine = () => { state.ok = true; state.error = null; state.at = new Date().toISOString(); };

/** Ce que Todo doit montrer de la tâche. */
function payload(item: Item) {
  const project = getProject(item.projectId);
  return {
    title: item.title, notes: item.description || null, dueDate: item.dueDate,
    tags: project ? [project.name] : [], link: `${PUBLIC_URL}/p/${encodeURIComponent(item.projectId)}?t=${item.id}`,
  };
}

/**
 * Après une modification faite ici : met Todo d'accord. Datée → créée ou mise à jour dans Todo ;
 * date retirée ici → la jumelle de Todo disparaît (la tâche reste ici). Une erreur n'empêche jamais d'enregistrer.
 */
export async function push(item: Item): Promise<Item> {
  if (NO_SYNC) return item;
  try {
    const wanted = item.kind === 'tache' && !!item.dueDate;
    if (!wanted) {
      if (item.todoId) {
        // déjà cochée dans Todo : elle reste dans son historique
        if (item.status !== 'fait') await todo('DELETE', `/api/tasks/${encodeURIComponent(item.todoId)}`);
        item = saveItem({ ...item, todoId: null });
      }
      fine();
      return item;
    }
    let task: TodoTask | null = null;
    if (item.todoId) task = await todo<TodoTask>('PATCH', `/api/tasks/${encodeURIComponent(item.todoId)}`, { ...payload(item), completed: item.status === 'fait' });
    if (!task) {
      if (item.status === 'fait') { fine(); return item.todoId ? saveItem({ ...item, todoId: null }) : item; }
      task = await todo<TodoTask>('POST', '/api/tasks', { ...payload(item), externalId: PREFIX + item.id });
      if (task?.completedAt) task = await todo<TodoTask>('PATCH', `/api/tasks/${encodeURIComponent(task.id)}`, { ...payload(item), completed: false });
    }
    if (task && task.id !== item.todoId) item = saveItem({ ...item, todoId: task.id });
    fine();
  } catch (e) { fail(e); }
  return item;
}

/** Retire la jumelle de Todo d'une tâche supprimée ici (sauf si elle y est cochée : historique). */
export async function forget(item: Item): Promise<void> {
  if (NO_SYNC || !item.todoId || item.status === 'fait') return;
  try { await todo('DELETE', `/api/tasks/${encodeURIComponent(item.todoId)}`); fine(); } catch (e) { fail(e); }
}

/** Ce qui s'est passé dans Todo revient ici ; et les tâches datées pas encore parties (Todo injoignable) repartent. */
export async function pull(): Promise<void> {
  if (NO_SYNC) return;
  try {
    const tasks = (await todo<{ tasks: TodoTask[] }>('GET', `/api/tasks?external=${encodeURIComponent(PREFIX)}&status=all&limit=500`))?.tasks ?? [];
    const byItem = new Map(tasks.filter((t) => t.externalId?.startsWith(PREFIX)).map((t) => [t.externalId!.slice(PREFIX.length), t]));
    const now = new Date().toISOString();
    for (const item of listItems({ kind: 'tache' })) {
      const t = byItem.get(item.id);
      if (item.todoId && !t) {
        // supprimée dans Todo : elle revient ici, sans date
        saveItem({ ...item, todoId: null, dueDate: null, updatedAt: now });
        continue;
      }
      if (!t) {
        if (item.dueDate && item.status !== 'fait') await push(item);
        continue;
      }
      const status = t.completedAt ? 'fait' : item.status === 'fait' ? 'a_faire' : item.status;
      const next: Item = {
        ...item, todoId: t.id, title: t.title, description: t.notes ?? '', dueDate: t.dueDate, status,
        doneAt: status === 'fait' ? (item.doneAt ?? t.completedAt) : null,
      };
      const changed = (['todoId', 'title', 'description', 'dueDate', 'status'] as const).some((k) => next[k] !== item[k]);
      if (changed) saveItem({ ...next, updatedAt: now });
    }
    fine();
  } catch (e) { fail(e); }
}

let last = 0;
let running: Promise<void> | null = null;
/** Une synchro, au plus toutes les 10 s (les pages la déclenchent en s'ouvrant). */
export function pullSoon(force = false): Promise<void> {
  if (running) return running;
  if (!force && Date.now() - last < 10_000) return Promise.resolve();
  last = Date.now();
  running = pull().finally(() => { running = null; });
  return running;
}

export function startSync(): () => void {
  if (NO_SYNC) return () => {};
  void pullSoon(true);
  const timer = setInterval(() => void pullSoon(true), 60_000);
  return () => clearInterval(timer);
}
