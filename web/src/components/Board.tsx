// Le tableau d'un projet : 4 colonnes (à faire, en cours, à vérifier, fait), stories et tâches mêlées.
// Glisser une carte d'une colonne à l'autre change son statut ; un clic ouvre sa fiche.
import { useState, type DragEvent } from 'react';
import { CircleHelp, Layers, MessageCircle } from 'lucide-react';
import { cx } from 'vibe-design';
import { STATUSES, STATUS_HINT, STATUS_LABEL, type Item, type Status } from '@shared/types';
import { useItemActions } from '@/lib/queries';
import { DateChip } from '@/components/items';

const ACCENT: Record<Status, string> = { a_faire: 'var(--muted)', en_cours: 'var(--hud)', a_verifier: 'var(--warn)', fait: 'var(--good)' };
const DONE_SHOWN = 12;

/** Une question d'un agent attend une réponse d'Aymeric. */
export const waitsForMe = (i: Item) => i.status === 'a_verifier' && !!i.comments.length && i.comments.at(-1)!.author !== 'Aymeric';

export function Board({ items, onOpen }: { items: Item[]; onOpen: (id: string) => void }) {
  const { update } = useItemActions();
  const [over, setOver] = useState<Status | null>(null);
  const [allDone, setAllDone] = useState(false);
  const stories = items.filter((i) => i.kind === 'story');

  const drop = (status: Status) => (e: DragEvent) => {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData('text/plain');
    const it = items.find((i) => i.id === id);
    if (it && it.status !== status) update.mutate({ id, status });
  };

  return (
    <div className="-mx-1 grid grid-cols-[repeat(4,minmax(15rem,1fr))] items-start gap-3 overflow-x-auto px-1 pb-2">
      {STATUSES.map((s) => {
        const col = items.filter((i) => i.status === s).sort(s === 'fait'
          ? (a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')
          : (a, b) => (a.kind === 'story' ? 0 : 1) - (b.kind === 'story' ? 0 : 1) || a.position - b.position);
        const shown = s === 'fait' && !allDone ? col.slice(0, DONE_SHOWN) : col;
        return (
          <section key={s} onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver((o) => (o === s ? null : o))} onDrop={drop(s)}
            className={cx('flex min-h-40 flex-col gap-2 rounded-xl border bg-panel/40 p-2.5 transition', over === s ? 'border-hud/60 bg-hud/5' : 'border-line')}>
            <header className="flex items-baseline gap-2 px-1" title={STATUS_HINT[s]}>
              <span className="size-2 shrink-0 self-center rounded-full" style={{ background: ACCENT[s] }} />
              <span className="text-sm font-semibold text-text">{STATUS_LABEL[s]}</span>
              <span className="num text-xs text-muted">{col.length}</span>
            </header>
            {shown.map((i) => <Card key={i.id} item={i} story={stories.find((x) => x.id === i.parentId)} tasks={i.kind === 'story' ? items.filter((t) => t.parentId === i.id) : []} onOpen={() => onOpen(i.id)} />)}
            {!col.length && <p className="px-1 py-3 text-center text-xs text-faint">{STATUS_HINT[s]}</p>}
            {s === 'fait' && col.length > DONE_SHOWN && (
              <button type="button" className="text-xs text-muted hover:text-hud" onClick={() => setAllDone((v) => !v)}>
                {allDone ? 'Ne garder que les plus récentes' : `Voir les ${col.length - DONE_SHOWN} plus anciennes`}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Card({ item, story, tasks, onOpen }: { item: Item; story?: Item; tasks: Item[]; onOpen: () => void }) {
  const isStory = item.kind === 'story';
  const done = tasks.filter((t) => t.status === 'fait').length;
  const asking = waitsForMe(item);
  return (
    <div role="button" tabIndex={0} draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', item.id); e.dataTransfer.effectAllowed = 'move'; }}
      onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
      className={cx('flex cursor-pointer flex-col gap-1.5 rounded-lg border bg-panel p-2.5 text-left shadow-sm transition hover:border-hud/50',
        isStory ? 'border-l-[3px] border-line border-l-hud/70' : 'border-line', asking && 'border-warn/60')}>
      {isStory && <span className="label inline-flex items-center gap-1 !text-hud/80"><Layers size={10} /> Story</span>}
      <span className={cx('leading-snug', isStory ? 'font-display text-[15px] font-semibold text-text' : 'text-sm text-text', item.status === 'fait' && 'text-muted line-through')}>{item.title}</span>
      {item.description && !isStory && <span className="line-clamp-2 text-[11px] text-muted">{item.description}</span>}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 empty:hidden">
        {asking && <span className="inline-flex items-center gap-1 rounded-full bg-warn/15 px-1.5 py-0.5 text-[10px] font-medium text-warn"><CircleHelp size={10} /> Question pour toi</span>}
        {story && <span className="inline-flex max-w-full items-center gap-1 truncate text-[11px] text-muted"><Layers size={10} /> {story.title}</span>}
        {item.dueDate && <DateChip date={item.dueDate} done={item.status === 'fait'} />}
        {item.comments.length > 0 && <span className="inline-flex items-center gap-1 text-[11px] text-muted"><MessageCircle size={10} /> {item.comments.length}</span>}
        {isStory && tasks.length > 0 && (
          <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-muted">
            <span className="num">{done}/{tasks.length}</span>
            <span className="h-1 w-12 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-good" style={{ width: `${(done / tasks.length) * 100}%` }} /></span>
          </span>
        )}
      </div>
    </div>
  );
}
