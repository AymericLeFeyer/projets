// La vue d'ensemble : tous les projets sur une seule page, un projet par ligne (swimlane), dans l'ordre de la page
// Projets (favoris en tête). Chaque ligne a les colonnes du tableau d'un projet, sans « Fait » : les tâches terminées
// sont cachées. « À valider » n'apparaît que s'il reste des tâches à ce statut. Glisser une carte dans une autre
// colonne de sa ligne change son statut ; un clic ouvre sa fiche. Les projets sans tâche ouverte se replient en bas.
import { useState, type DragEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CircleHelp, Layers, MessageCircle } from 'lucide-react';
import { Empty, PageHeader, cx } from 'vibe-design';
import { STATUSES, STATUS_HINT, STATUS_LABEL, type Item, type ProjectSummary, type Status } from '@shared/types';
import { useItemActions, useOpenItems, useProjects } from '@/lib/queries';
import { DateChip, ItemSheet, LaunchButton } from '@/components/items';
import { ProjectIcon } from '@/components/ProjectIcon';
import { SyncChip } from '@/components/SyncChip';
import { waitsForMe } from '@/components/Board';

const ACCENT: Record<Status, string> = { a_faire: 'var(--muted)', en_cours: 'var(--hud)', a_verifier: 'var(--warn)', a_valider: '#a78bfa', fait: 'var(--good)', en_pause: 'var(--faint)' };

export function Ensemble() {
  const { data: projects } = useProjects();
  const { data: items } = useOpenItems();
  const [params, setParams] = useSearchParams();
  const [showEmpty, setShowEmpty] = useState(false);
  if (!projects || !items) return <Empty>Chargement…</Empty>;

  const tasks = items.filter((i) => i.kind === 'tache');
  // « À valider » ne sert plus qu'aux anciennes tâches, « En pause » qu'aux tâches mises de côté : leur colonne n'apparaît que s'il y en a
  const columns = STATUSES.filter((s) => s !== 'fait' && ((s !== 'a_valider' && s !== 'en_pause') || tasks.some((t) => t.status === s)));
  const live = projects.filter((p) => !p.archived);
  const lanes = live.map((p) => ({ p, tasks: tasks.filter((t) => t.projectId === p.id), stories: items.filter((i) => i.kind === 'story' && i.projectId === p.id) }));
  const paused = tasks.filter((t) => t.status === 'en_pause').length;
  const busy = lanes.filter((l) => l.tasks.length), idle = lanes.filter((l) => !l.tasks.length);
  const current = items.find((i) => i.id === params.get('t'));
  const open = (id: string | null) => setParams(id ? { t: id } : {}, { replace: true });
  const grid = { gridTemplateColumns: `repeat(${columns.length}, minmax(13rem, 1fr))` };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader kicker="Projets" title="Vue d’ensemble" right={<SyncChip />} />
      <p className="-mt-2 text-xs text-muted">
        <b className="num text-text">{tasks.filter((t) => t.status !== 'en_pause').length}</b> tâches ouvertes{paused ? <> (et <b className="num text-text">{paused}</b> en pause)</> : null} dans <b className="num text-text">{busy.length}</b> projets. Les tâches terminées sont cachées.
      </p>

      <div className="-mx-1 overflow-x-auto px-1 pb-2">
        <div className="flex min-w-max flex-col gap-3 lg:min-w-0">
          {/* les titres des colonnes, une seule fois, collés en haut */}
          <div className="sticky top-0 z-10 grid gap-3 border border-transparent bg-bg/90 px-2.5 py-1.5 backdrop-blur" style={grid}>
            {columns.map((s) => (
              <div key={s} className="flex items-baseline gap-2 px-2" title={STATUS_HINT[s]}>
                <span className="size-2 shrink-0 self-center rounded-full" style={{ background: ACCENT[s] }} />
                <span className="text-sm font-semibold text-text">{STATUS_LABEL[s]}</span>
                <span className="num text-xs text-muted">{tasks.filter((t) => t.status === s).length}</span>
              </div>
            ))}
          </div>
          {busy.map((l) => <Lane key={l.p.id} project={l.p} tasks={l.tasks} stories={l.stories} columns={columns} grid={grid} onOpen={open} />)}
          {!busy.length && <Empty>Aucune tâche ouverte : tout est fait.</Empty>}
        </div>
      </div>

      {idle.length > 0 && (
        <div>
          <button type="button" className="btn" onClick={() => setShowEmpty((v) => !v)}>
            {showEmpty ? 'Cacher' : 'Voir'} les {idle.length} projets sans tâche ouverte
          </button>
          {showEmpty && (
            <div className="mt-3 flex flex-wrap gap-2">
              {idle.map(({ p }) => (
                <Link key={p.id} to={`/p/${p.id}`} className="panel inline-flex items-center gap-2 px-3 py-2 text-sm text-text transition hover:border-hud/50 hover:text-hud">
                  <ProjectIcon project={p} size={18} /> {p.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {current && <ItemSheet item={current} stories={items.filter((i) => i.kind === 'story' && i.projectId === current.projectId)}
        tasks={tasks.filter((t) => t.projectId === current.projectId)} onOpen={open} onClose={() => open(null)} />}
    </div>
  );
}

function Lane({ project: p, tasks, stories, columns, grid, onOpen }: {
  project: ProjectSummary; tasks: Item[]; stories: Item[]; columns: Status[]; grid: { gridTemplateColumns: string }; onOpen: (id: string) => void;
}) {
  const { update } = useItemActions();
  const [over, setOver] = useState<Status | null>(null);
  const storyOf = (t: Item) => stories.find((s) => s.id === t.parentId);
  const asking = tasks.filter(waitsForMe).length;
  const drop = (status: Status) => (e: DragEvent) => {
    e.preventDefault();
    setOver(null);
    const t = tasks.find((x) => x.id === e.dataTransfer.getData('text/plain'));
    // une carte ne change que de colonne, jamais de projet
    if (t && t.status !== status) update.mutate({ id: t.id, status });
  };
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-line bg-panel/40 p-2.5" style={{ boxShadow: `inset 3px 0 0 ${p.color}` }} aria-label={p.name}>
      <header className="flex items-center gap-2 px-1">
        <ProjectIcon project={p} size={20} />
        <Link to={`/p/${p.id}`} className="truncate font-display text-[15px] font-semibold text-text hover:text-hud">{p.name}</Link>
        <span className="num text-xs text-muted">{tasks.length}</span>
        {asking > 0 && <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[10px] text-warn">{asking} pour toi</span>}
        <span className="ml-auto">{tasks.some((t) => t.status === 'a_faire') && <LaunchButton projectId={p.id} />}</span>
      </header>
      <div className="grid items-start gap-3" style={grid}>
        {columns.map((s) => {
          const col = tasks.filter((t) => t.status === s)
            .sort((a, b) => (storyOf(a)?.position ?? Infinity) - (storyOf(b)?.position ?? Infinity) || a.position - b.position);
          return (
            <div key={s} onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver((o) => (o === s ? null : o))} onDrop={drop(s)}
              className={cx('flex min-h-12 flex-col gap-1.5 rounded-lg border border-transparent p-1 transition', over === s && 'border-hud/60 bg-hud/5')}>
              {col.map((t) => <LaneCard key={t.id} item={t} story={storyOf(t)} onOpen={onOpen} />)}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function LaneCard({ item, story, onOpen }: { item: Item; story?: Item; onOpen: (id: string) => void }) {
  const asking = waitsForMe(item);
  return (
    <div role="button" tabIndex={0} draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', item.id); e.dataTransfer.effectAllowed = 'move'; }}
      onClick={() => onOpen(item.id)} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(item.id); }}
      className={cx('flex cursor-pointer flex-col gap-1 rounded-lg border bg-panel p-2 text-left shadow-sm transition hover:border-hud/50', asking ? 'border-warn/60' : 'border-line')}>
      {story && <span className="flex min-w-0 items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted"><Layers size={10} className="shrink-0" /><span className="truncate">{story.title}</span></span>}
      <span className="line-clamp-3 text-[13px] leading-snug text-text">{item.title}</span>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 empty:hidden">
        {asking && <span className="inline-flex items-center gap-1 rounded-full bg-warn/15 px-1.5 py-0.5 text-[10px] font-medium text-warn"><CircleHelp size={10} /> Question pour toi</span>}
        {item.dueDate && <DateChip date={item.dueDate} />}
        {item.comments.length > 0 && <span className="inline-flex items-center gap-1 text-[11px] text-muted"><MessageCircle size={10} /> {item.comments.length}</span>}
      </div>
    </div>
  );
}
