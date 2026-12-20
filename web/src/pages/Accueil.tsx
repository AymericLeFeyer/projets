// Tous les projets (les favoris en tête), avec une recherche par nom (sans accents ni casse, en direct).
// L'ajout d'une tâche se fait depuis la page d'un projet.
// Quatre filtres combinables (gardés dans l'adresse) : les projets avec une tâche à faire, en cours, à vérifier, à valider.
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Archive, CircleCheckBig, CircleDot, FolderPlus, Layers, LoaderCircle, MessageCircleQuestion, Search, Star, X } from 'lucide-react';
import { Empty, PageHeader, Panel, cx } from 'vibe-design';
import type { ProjectSummary } from '@shared/types';
import { useProjectActions, useProjects } from '@/lib/queries';
import { SyncChip } from '@/components/SyncChip';
import { DropHint, ProjectIcon, useIconDrop } from '@/components/ProjectIcon';

export function Accueil() {
  const { data: projects } = useProjects();
  const [showArchived, setShowArchived] = useState(false);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  if (!projects) return <Empty>Chargement…</Empty>;
  const all = projects.filter((p) => !p.archived);
  const q = fold(query.trim()), searching = q.length > 0;
  const matches = (p: ProjectSummary) => !searching || fold(p.name).includes(q);
  const archived = projects.filter((p) => p.archived && matches(p));
  const active = FILTERS.filter((f) => params.has(f.key)), filtering = active.length > 0;
  const live = all.filter((p) => matches(p) && active.every((f) => f.count(p) > 0));
  const toggle = (key: string) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (next.has(key)) next.delete(key); else next.set(key, '1');
    return next;
  }, { replace: true });
  const clear = () => setParams((prev) => { const next = new URLSearchParams(prev); for (const f of FILTERS) next.delete(f.key); return next; }, { replace: true });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader kicker="Projets" title="Tous les projets" right={<SyncChip />} />
      <Panel>
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher un projet…"
            onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }}
            aria-label="Chercher un projet par son nom" className="h-10 w-full pr-9 pl-9 text-sm" />
          {query && <button type="button" onClick={() => setQuery('')} title="Effacer la recherche" aria-label="Effacer la recherche"
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted hover:text-text"><X size={14} /></button>}
        </div>
      </Panel>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrer les projets">
        <span className="label mr-1">Avec une tâche</span>
        {FILTERS.map((f) => (
          <FilterToggle key={f.key} on={params.has(f.key)} onClick={() => toggle(f.key)} icon={f.icon}
            label={f.label} count={all.filter((p) => f.count(p) > 0).length} />
        ))}
        {filtering && <button type="button" className="btn" onClick={clear}><X size={13} /> Tout afficher</button>}
      </div>

      {(filtering || searching) && live.length === 0 ? (
        <Empty>
          Aucun projet{searching ? <> dont le nom contient « {query.trim()} »</> : ''}
          {filtering ? <> {searching ? 'et qui a' : 'n’a'} {active.length > 1 ? 'à la fois ' : ''}{listing(active.map((f) => `une tâche ${f.label.toLowerCase()}`))}</> : ''}.
        </Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {live.map((p) => <ProjectCard key={p.id} p={p} />)}
          {!filtering && !searching && <NewProject />}
        </div>
      )}

      {!filtering && archived.length > 0 && (
        <div>
          <button type="button" className="btn" onClick={() => setShowArchived((s) => !s)}><Archive size={13} /> Archivés ({archived.length})</button>
          {showArchived && <div className="mt-3 grid gap-3 opacity-70 sm:grid-cols-2 xl:grid-cols-3">{archived.map((p) => <ProjectCard key={p.id} p={p} />)}</div>}
        </div>
      )}
    </div>
  );
}

/** Dans l'ordre du travail : à faire, en cours, à vérifier (des questions pour Aymeric), à valider (fait, à regarder). */
const FILTERS: { key: string; label: string; icon: ReactNode; count: (p: ProjectSummary) => number }[] = [
  { key: 'afaire', label: 'À faire', icon: <CircleDot size={13} />, count: (p) => p.open },
  { key: 'encours', label: 'En cours', icon: <LoaderCircle size={13} />, count: (p) => p.doing },
  { key: 'verifier', label: 'À vérifier', icon: <MessageCircleQuestion size={13} />, count: (p) => p.verify },
  { key: 'valider', label: 'À valider', icon: <CircleCheckBig size={13} />, count: (p) => p.validate },
];

/** Pour comparer sans accents ni casse : « Équipe » → « equipe ». */
function fold(s: string) {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** « a », « a et b », « a, b et c » */
function listing(words: string[]) {
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} et ${words.at(-1)}` : words[0];
}

function FilterToggle({ on, onClick, icon, label, count }: { on: boolean; onClick: () => void; icon: ReactNode; label: string; count: number }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} title={on ? 'Retirer ce filtre' : `N’afficher que les projets avec une tâche ${label.toLowerCase()}`}
      className={cx('btn', on && 'btn-primary')}>
      {icon} {label}
      <span className={cx('num rounded-full px-1.5 text-[10px]', on ? 'bg-hud/20' : 'bg-line text-muted')}>{count}</span>
    </button>
  );
}

function ProjectCard({ p }: { p: ProjectSummary }) {
  const { update } = useProjectActions();
  const total = p.open + p.doing + p.done;
  const drop = useIconDrop(p.id);
  return (
    <Link to={`/p/${p.id}`} {...drop.handlers} className="panel group relative flex flex-col gap-2 p-4 transition hover:border-hud/50">
      <DropHint over={drop.over} />
      <div className="flex items-center gap-2">
        <ProjectIcon project={p} size={26} />
        <span className="truncate font-display text-base font-semibold text-text group-hover:text-hud">{p.name}</span>
        <span className="ml-auto flex shrink-0 gap-1">
          {p.check > 0 && <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[10px] text-warn">{p.check} pour toi</span>}
          {p.doing > 0 && <span className="rounded-full bg-hud/15 px-2 py-0.5 text-[10px] text-hud">{p.doing} en cours</span>}
        </span>
        <button type="button" aria-pressed={p.favorite} title={p.favorite ? 'Retirer des favoris' : 'Mettre en favori : en tête de la liste'}
          aria-label={p.favorite ? 'Retirer des favoris' : 'Mettre en favori'}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); update.mutate({ id: p.id, favorite: !p.favorite }); }}
          className={cx('-my-1 -mr-1 shrink-0 rounded p-1 transition', p.favorite ? 'text-warn' : 'text-faint opacity-60 hover:text-warn hover:opacity-100')}>
          <Star size={14} fill={p.favorite ? 'currentColor' : 'none'} />
        </button>
      </div>
      <p className="line-clamp-2 min-h-9 text-xs text-muted">{p.description}</p>
      <div className="flex items-center gap-3 text-[11px] text-muted">
        <span><b className="num text-text">{p.open + p.doing}</b> à faire</span>
        {p.stories > 0 && <span className="inline-flex items-center gap-1"><Layers size={11} /> {p.stories}</span>}
        {total > 0 && (
          <span className="ml-auto h-1 w-20 overflow-hidden rounded-full bg-line">
            <span className="block h-full rounded-full" style={{ width: `${(p.done / total) * 100}%`, background: p.color }} />
          </span>
        )}
      </div>
    </Link>
  );
}

function NewProject() {
  const { create } = useProjectActions();
  const [name, setName] = useState('');
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="flex min-h-28 items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm text-muted transition hover:border-hud/50 hover:text-hud">
        <FolderPlus size={16} /> Nouveau projet
      </button>
    );
  }
  return (
    <form className="panel flex flex-col gap-2 p-4" onSubmit={(e) => { e.preventDefault(); if (name.trim()) create.mutate({ name: name.trim() }, { onSuccess: () => { setName(''); setOpen(false); } }); }}>
      <span className="label">Nouveau projet</span>
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Nom du projet"
        className="h-10 rounded-lg border border-line bg-panel-2 px-3 text-sm text-text outline-none focus:border-hud/60" />
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={!name.trim()}>Créer</button>
        <button type="button" className="btn" onClick={() => setOpen(false)}>Annuler</button>
      </div>
    </form>
  );
}
