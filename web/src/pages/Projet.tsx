// Un projet : ses stories (avec leurs tâches), ses tâches en vrac, et ce qui est fait.
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, ChevronDown, ChevronRight, ExternalLink, FolderGit2, GitBranch, Layers, Pencil } from 'lucide-react';
import { Empty, Notice, PageHeader, Panel, cx } from 'vibe-design';
import type { Item, Project } from '@shared/types';
import { useProject, useProjectActions } from '@/lib/queries';
import { ItemSheet, QuickAdd, StatusBox, TaskRow } from '@/components/items';
import { useItemActions } from '@/lib/queries';

/** Les tâches ouvertes d'abord (en cours en tête), par position. */
const order = (a: Item, b: Item) => (a.status === 'en_cours' ? 0 : 1) - (b.status === 'en_cours' ? 0 : 1) || a.position - b.position;

export function Projet() {
  const { id = '' } = useParams();
  const { data, error } = useProject(id);
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const openId = params.get('t');
  const open = (itemId: string | null) => setParams(itemId ? { t: itemId } : {}, { replace: true });

  if (error) return <Notice tone="warn">Projet introuvable. <Link to="/" className="underline">Retour aux projets</Link></Notice>;
  if (!data) return <Empty>Chargement…</Empty>;
  const { project, items } = data;
  const stories = items.filter((i) => i.kind === 'story');
  const tasks = items.filter((i) => i.kind === 'tache');
  const openStories = stories.filter((s) => s.status !== 'fait').sort(order);
  const loose = tasks.filter((t) => t.status !== 'fait' && !openStories.some((s) => s.id === t.parentId)).sort(order);
  const done = items.filter((i) => i.status === 'fait').sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''));
  const current = items.find((i) => i.id === openId);

  return (
    <div className="flex flex-col gap-5">
      <Link to="/" className="inline-flex w-fit items-center gap-1 text-xs text-muted hover:text-text"><ArrowLeft size={13} /> Tous les projets</Link>
      <PageHeader kicker={<span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: project.color }} />Projet</span>}
        title={project.name} right={<ProjectLinks project={project} onEdit={() => setEditing(true)} />} />
      {project.description && <p className="-mt-2 max-w-3xl text-sm text-muted">{project.description}</p>}

      <Panel><QuickAdd projectId={project.id} allowStory /></Panel>

      {openStories.map((s) => (
        <StoryPanel key={s.id} story={s} tasks={tasks.filter((t) => t.parentId === s.id && t.status !== 'fait').sort(order)}
          doneCount={tasks.filter((t) => t.parentId === s.id && t.status === 'fait').length} onOpen={open} />
      ))}

      <Panel title={openStories.length ? 'Autres tâches' : 'Tâches'}>
        {loose.length ? <div className="-mx-2 flex flex-col">{loose.map((t) => <TaskRow key={t.id} item={t} onOpen={() => open(t.id)} />)}</div>
          : <Empty>Rien à faire ici. Note la prochaine idée au-dessus.</Empty>}
      </Panel>

      {done.length > 0 && (
        <div>
          <button type="button" className="inline-flex items-center gap-1 text-xs text-muted hover:text-text" onClick={() => setShowDone((s) => !s)}>
            {showDone ? <ChevronDown size={14} /> : <ChevronRight size={14} />} Fait ({done.length})
          </button>
          {showDone && <div className="mt-2 flex flex-col">{done.map((t) => <TaskRow key={t.id} item={t} story={stories.find((s) => s.id === t.parentId)} onOpen={() => open(t.id)} />)}</div>}
        </div>
      )}

      {current && <ItemSheet item={current} stories={openStories.filter((s) => s.id !== current.id)} onClose={() => open(null)} />}
      {editing && <ProjectSheet project={project} onClose={() => setEditing(false)} />}
    </div>
  );
}

function StoryPanel({ story, tasks, doneCount, onOpen }: { story: Item; tasks: Item[]; doneCount: number; onOpen: (id: string) => void }) {
  const { update } = useItemActions();
  const [adding, setAdding] = useState(false);
  const total = tasks.length + doneCount;
  return (
    <Panel title={<span className="inline-flex items-center gap-2"><Layers size={13} /> Story</span>}
      right={total > 0 ? <span className="num text-[11px] text-muted">{doneCount}/{total}</span> : undefined}>
      <div className="flex items-start gap-2.5">
        <div className="pt-1"><StatusBox item={story} onToggle={() => update.mutate({ id: story.id, status: story.status === 'fait' ? 'a_faire' : 'fait' })} /></div>
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpen(story.id)}>
          <div className="font-display text-base font-semibold text-text hover:text-hud">{story.title}</div>
          {story.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{story.description}</p>}
        </button>
      </div>
      <div className="-mx-2 mt-2 flex flex-col pl-5">
        {tasks.map((t) => <TaskRow key={t.id} item={t} onOpen={() => onOpen(t.id)} />)}
      </div>
      <div className="mt-2 pl-7">
        {adding ? <QuickAdd projectId={story.projectId} parentId={story.id} placeholder="Tâche de cette story…" />
          : <button type="button" className="text-xs text-muted hover:text-hud" onClick={() => setAdding(true)}>+ Ajouter une tâche à cette story</button>}
      </div>
    </Panel>
  );
}

function ProjectLinks({ project, onEdit }: { project: Project; onEdit: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {project.url && <a className="btn" href={project.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} /> L’appli</a>}
      {project.repo && <a className="btn" href={`https://github.com/${project.repo}`} target="_blank" rel="noopener noreferrer"><GitBranch size={13} /> GitHub</a>}
      {project.folder && <span className="inline-flex items-center gap-1 text-[11px] text-muted" title="Dossier sur le Mac"><FolderGit2 size={12} /> {project.folder}</span>}
      <button type="button" className="btn" onClick={onEdit}><Pencil size={13} /> Modifier</button>
    </div>
  );
}

const FIELDS: { key: 'name' | 'description' | 'folder' | 'repo' | 'url'; label: string; placeholder?: string }[] = [
  { key: 'name', label: 'Nom' },
  { key: 'description', label: 'Description' },
  { key: 'url', label: 'Adresse de l’appli', placeholder: 'https://…' },
  { key: 'repo', label: 'Dépôt GitHub', placeholder: 'AymericLeFeyer/nom' },
  { key: 'folder', label: 'Dossier sur le Mac', placeholder: '~/Git/nom' },
];

function ProjectSheet({ project, onClose }: { project: Project; onClose: () => void }) {
  const { update } = useProjectActions();
  const [draft, setDraft] = useState({ ...project });
  const save = () => {
    update.mutate({
      id: project.id, name: draft.name.trim() || project.name, description: draft.description.trim(), color: draft.color,
      url: draft.url?.trim() || null, repo: draft.repo?.trim() || null, folder: draft.folder?.trim() || null, archived: draft.archived,
    }, { onSuccess: onClose });
  };
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/40 backdrop-blur-[2px]" onClick={onClose}>
      <aside className="flex h-full w-full max-w-md flex-col gap-3 overflow-y-auto border-l border-line bg-bg p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Le projet">
        <span className="label !text-hud/80">Le projet</span>
        {FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1">
            <span className="label">{f.label}</span>
            {f.key === 'description'
              ? <textarea rows={3} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="rounded-lg border border-line bg-panel-2 p-2.5 text-sm text-text outline-none focus:border-hud/60" />
              : <input value={draft[f.key] ?? ''} placeholder={f.placeholder} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                  className="h-9 rounded-lg border border-line bg-panel-2 px-2.5 text-sm text-text outline-none focus:border-hud/60" />}
          </label>
        ))}
        <label className="flex items-center gap-2 text-sm">
          <span className="label">Couleur</span>
          <input type="color" value={draft.color} onChange={(e) => setDraft({ ...draft, color: e.target.value })} className="h-8 w-12 rounded border border-line bg-transparent" />
        </label>
        <label className={cx('flex items-center gap-2 text-sm', draft.archived ? 'text-warn' : 'text-muted')}>
          <input type="checkbox" checked={draft.archived} onChange={(e) => setDraft({ ...draft, archived: e.target.checked })} /> Archivé
        </label>
        <div className="mt-auto flex gap-2 pt-3">
          <button type="button" className="btn btn-primary" onClick={save} disabled={update.isPending}>Enregistrer</button>
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
        </div>
      </aside>
    </div>
  );
}
