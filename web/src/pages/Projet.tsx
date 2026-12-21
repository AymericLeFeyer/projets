// Un projet : la saisie rapide, puis le tableau en 4 colonnes (à faire, en cours, à vérifier, fait), stories et tâches mêlées.
import { useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, ExternalLink, FolderGit2, GitBranch, ImageOff, ImageUp, Pencil } from 'lucide-react';
import { Empty, Notice, PageHeader, Panel, cx } from 'vibe-design';
import { ICON_TYPES, type Project } from '@shared/types';
import { useProject, useProjectActions } from '@/lib/queries';
import { ItemSheet, LaunchButton, QuickAdd } from '@/components/items';
import { Board } from '@/components/Board';
import { DropHint, ProjectIcon, useIconDrop } from '@/components/ProjectIcon';

export function Projet() {
  const { id = '' } = useParams();
  const { data, error } = useProject(id);
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(false);
  const openId = params.get('t');
  const open = (itemId: string | null) => setParams(itemId ? { t: itemId } : {}, { replace: true });

  if (error) return <Notice tone="warn">Projet introuvable. <Link to="/" className="underline">Retour aux projets</Link></Notice>;
  if (!data) return <Empty>Chargement…</Empty>;
  const { project, items } = data;
  const openStories = items.filter((i) => i.kind === 'story' && i.status !== 'fait');
  const current = items.find((i) => i.id === openId);

  return (
    <div className="flex flex-col gap-5">
      <Link to="/" className="inline-flex w-fit items-center gap-1 text-xs text-muted hover:text-text"><ArrowLeft size={13} /> Tous les projets</Link>
      <PageHeader kicker={<span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: project.color }} />Projet</span>}
        title={<ProjectTitle project={project} />} right={<ProjectLinks project={project} onEdit={() => setEditing(true)} />} />
      {project.description && <p className="-mt-2 max-w-3xl text-sm text-muted">{project.description}</p>}

      <Panel><QuickAdd projectId={project.id} allowStory /></Panel>

      <Board items={items} onOpen={open} />

      {current && <ItemSheet item={current} stories={openStories.filter((s) => s.id !== current.id)} tasks={items.filter((t) => t.parentId === current.id)} onOpen={open} onClose={() => open(null)} />}
      {editing && <ProjectSheet project={project} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** Le nom du projet et son icône : on y glisse une image, ou on la choisit ; « Retirer l'image » rend l'icône de l'appli. */
function ProjectTitle({ project }: { project: Project }) {
  const drop = useIconDrop(project.id);
  const { removeIcon } = useProjectActions();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex min-w-0 items-center gap-3">
      <button type="button" {...drop.handlers} onClick={() => input.current?.click()} disabled={drop.pending}
        title="Glisse une image ici (PNG, JPG ou SVG, 1 Mo au plus), ou clique pour en choisir une"
        aria-label="Changer l’icône du projet" className="relative shrink-0 rounded-lg transition hover:opacity-80">
        <ProjectIcon project={project} size={44} />
        <DropHint over={drop.over}><ImageUp size={16} /></DropHint>
      </button>
      <input ref={input} type="file" accept={ICON_TYPES.join(',')} className="hidden"
        onChange={(e) => { void drop.upload(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="flex min-w-0 flex-col">
        <h1 className="truncate text-2xl font-semibold text-text md:text-3xl">{project.name}</h1>
        {project.iconAt && (
          <button type="button" className="inline-flex w-fit items-center gap-1 text-[11px] text-muted hover:text-text" disabled={removeIcon.isPending}
            onClick={() => removeIcon.mutate(project.id)} title={project.url ? 'Revenir à l’icône de l’appli' : 'Revenir à l’icône neutre'}>
            <ImageOff size={11} /> Retirer l’image
          </button>
        )}
      </div>
    </div>
  );
}

function ProjectLinks({ project, onEdit }: { project: Project; onEdit: () => void }) {
  return (
    <div className="flex flex-col gap-1.5 sm:items-end">
      {project.folder && <span className="inline-flex min-w-0 items-center gap-1 break-all font-mono text-[11px] text-muted" title="Dossier sur le Mac"><FolderGit2 size={12} className="shrink-0" /> {project.folder}</span>}
      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
        {project.url && <a className="btn" href={project.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} /> L’appli</a>}
        {project.repo && <a className="btn" href={`https://github.com/${project.repo}`} target="_blank" rel="noopener noreferrer"><GitBranch size={13} /> GitHub</a>}
        <button type="button" className="btn" onClick={onEdit}><Pencil size={13} /> Modifier</button>
        <LaunchButton projectId={project.id} />
      </div>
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
