// Le tableau d'un projet : 5 colonnes (à faire, en cours, à vérifier, à valider, fait).
// Chaque tâche a sa carte dans la colonne de son statut, avec le rappel de sa story en tête (un clic ouvre la story) :
// les tâches d'une même story peuvent être à des étapes différentes. Une story n'a sa propre carte que tant qu'elle n'a
// pas de tâche. Glisser une carte d'une colonne à l'autre change son statut ; un clic ouvre sa fiche.
import { useState, type DragEvent, type MouseEvent } from 'react';
import { Check, CircleHelp, Layers, MessageCircle } from 'lucide-react';
import { cx } from 'vibe-design';
import { STATUSES, STATUS_HINT, STATUS_LABEL, type Item, type Status } from '@shared/types';
import { useItemActions } from '@/lib/queries';
import { DateChip } from '@/components/items';

const ACCENT: Record<Status, string> = { a_faire: 'var(--muted)', en_cours: 'var(--hud)', a_verifier: 'var(--warn)', a_valider: '#a78bfa', fait: 'var(--good)' };
const DONE_SHOWN = 12;

/** Une question d'un agent attend une réponse d'Aymeric. */
export const waitsForMe = (i: Item) => i.status === 'a_verifier' && !!i.comments.length && i.comments.at(-1)!.author !== 'Aymeric';

export function Board({ items, onOpen }: { items: Item[]; onOpen: (id: string) => void }) {
  const { update } = useItemActions();
  const [over, setOver] = useState<Status | null>(null);
  const [allDone, setAllDone] = useState(false);
  const stories = items.filter((i) => i.kind === 'story');
  const storyOf = (i: Item) => (i.kind === 'tache' ? stories.find((s) => s.id === i.parentId) : undefined);
  const hasTasks = (s: Item) => items.some((t) => t.parentId === s.id);
  // une story représentée par ses tâches n'a plus de carte à elle
  const cards = items.filter((i) => i.kind === 'tache' || !hasTasks(i));

  const drop = (status: Status) => (e: DragEvent) => {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData('text/plain');
    const it = items.find((i) => i.id === id);
    if (it && it.status !== status) update.mutate({ id, status });
  };

  return (
    <div className="-mx-1 grid grid-cols-[repeat(5,minmax(14rem,1fr))] items-start gap-3 overflow-x-auto px-1 pb-2">
      {STATUSES.map((s) => {
        // les tâches d'une même story restent groupées dans la colonne
        const col = cards.filter((i) => i.status === s).sort(s === 'fait'
          ? (a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')
          : (a, b) => (storyOf(a)?.position ?? (a.kind === 'story' ? a.position : Infinity)) - (storyOf(b)?.position ?? (b.kind === 'story' ? b.position : Infinity)) || a.position - b.position);
        const shown = s === 'fait' && !allDone ? col.slice(0, DONE_SHOWN) : col;
        return (
          <section key={s} onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver((o) => (o === s ? null : o))} onDrop={drop(s)}
            className={cx('flex min-h-40 flex-col gap-2 rounded-xl border bg-panel/40 p-2.5 transition', over === s ? 'border-hud/60 bg-hud/5' : 'border-line')}>
            <header className="flex items-baseline gap-2 px-1" title={STATUS_HINT[s]}>
              <span className="size-2 shrink-0 self-center rounded-full" style={{ background: ACCENT[s] }} />
              <span className="text-sm font-semibold text-text">{STATUS_LABEL[s]}</span>
              <span className="num text-xs text-muted">{col.length}</span>
            </header>
            {shown.map((i) => <Card key={i.id} item={i} story={storyOf(i)} onOpen={onOpen} />)}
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

function Card({ item, story, onOpen: openId }: { item: Item; story?: Item; onOpen: (id: string) => void }) {
  const isStory = item.kind === 'story';
  const asking = waitsForMe(item);
  const { update } = useItemActions();
  const validate = (e: MouseEvent) => { e.stopPropagation(); update.mutate({ id: item.id, status: 'fait' }); };
  const onOpen = () => openId(item.id);
  return (
    <div role="button" tabIndex={0} draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', item.id); e.dataTransfer.effectAllowed = 'move'; }}
      onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
      className={cx('flex cursor-pointer flex-col gap-1.5 rounded-lg border bg-panel p-2.5 text-left shadow-sm transition hover:border-hud/50',
        isStory ? 'border-l-[3px] border-line border-l-hud/70' : 'border-line', asking && 'border-warn/60')}>
      {isStory && <span className="label inline-flex items-center gap-1 !text-hud/80"><Layers size={10} /> Story</span>}
      {story && (
        <button type="button" onClick={(e) => { e.stopPropagation(); openId(story.id); }} title="Ouvrir la story"
          className="inline-flex max-w-full items-center gap-1 self-start truncate text-[10.5px] font-medium uppercase tracking-wide text-hud/80 hover:text-hud">
          <Layers size={10} className="shrink-0" /> <span className="truncate">{story.title}</span>
        </button>
      )}
      <span className={cx('leading-snug', isStory ? 'font-display text-[15px] font-semibold text-text' : 'text-sm text-text', item.status === 'fait' && 'text-muted line-through')}>{item.title}</span>
      {item.description && <span className="line-clamp-2 text-[11px] text-muted">{item.description}</span>}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 empty:hidden">
        {asking && <span className="inline-flex items-center gap-1 rounded-full bg-warn/15 px-1.5 py-0.5 text-[10px] font-medium text-warn"><CircleHelp size={10} /> Question pour toi</span>}
        {item.dueDate && <DateChip date={item.dueDate} done={item.status === 'fait'} />}
        {item.comments.length > 0 && <span className="inline-flex items-center gap-1 text-[11px] text-muted"><MessageCircle size={10} /> {item.comments.length}</span>}
        {item.status === 'a_valider' && (
          <button type="button" onClick={validate} title="C’est bon : passer en fait"
            className="ml-auto inline-flex items-center gap-1 rounded-full border border-good/50 px-2 py-0.5 text-[11px] font-medium text-good hover:bg-good/10">
            <Check size={11} strokeWidth={3} /> Valider
          </button>
        )}
      </div>
    </div>
  );
}
