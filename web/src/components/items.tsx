// Les briques des tâches : ligne, saisie rapide, fiche.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, Check, CircleDot, CircleHelp, Layers, ListChecks, Pause, Plus, Rocket, Trash2, X } from 'lucide-react';
import { Segmented, cx } from 'vibe-design';
import { STATUSES, STATUS_HINT, STATUS_LABEL, type Item, type Project, type Status } from '@shared/types';
import { useItemActions, useLaunch } from '@/lib/queries';
import { dayLabel, isLate, quickDates } from '@/lib/dates';

/** La touche de raccourci : ⌘ sur Mac, Ctrl ailleurs (les deux marchent partout). */
const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';

/**
 * « Lancer » : sans `item`, toutes les tâches à faire du projet ; avec, cette tâche (ou cette story) seulement.
 * Le Chef de projet du QG la reçoit et la confie au Développeur. Une confirmation d'abord : ça lance un vrai travail.
 */
export function LaunchButton({ projectId, item, label = 'Lancer' }: { projectId: string; item?: Item; label?: string }) {
  const launch = useLaunch();
  const what = !item ? 'toutes les tâches « à faire » de ce projet' : item.kind === 'story' ? 'les tâches « à faire » de cette story' : 'cette tâche';
  const go = () => { if (window.confirm(`Confier ${what} au Chef de projet du QG ?`)) launch.mutate({ projectId, ...(item ? { itemId: item.id } : {}) }); };
  return (
    <button type="button" className="btn" onClick={go} disabled={launch.isPending} title={`Le Chef de projet du QG prend ${what} et les confie au Développeur`}>
      <Rocket size={13} /> {launch.isPending ? 'Envoi…' : label}
    </button>
  );
}

/** La case : cocher = fait ; « en cours » se voit à son point. */
export function StatusBox({ item, onToggle }: { item: Item; onToggle: () => void }) {
  const done = item.status === 'fait';
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onToggle(); }} aria-label={done ? 'Rouvrir' : 'Marquer fait'}
      title={done ? 'Rouvrir' : 'Marquer fait'}
      className={cx('flex size-5 shrink-0 items-center justify-center rounded-md border transition',
        done ? 'border-good bg-good/20 text-good' : item.status === 'en_cours' ? 'border-hud text-hud' : item.status === 'a_verifier' ? 'border-warn text-warn' : item.status === 'en_pause' ? 'border-faint text-faint' : 'border-muted/60 text-transparent hover:border-hud hover:text-hud/60')}>
      {done ? <Check size={13} strokeWidth={3} /> : item.status === 'en_cours' ? <CircleDot size={11} /> : item.status === 'a_verifier' ? <CircleHelp size={12} /> : item.status === 'en_pause' ? <Pause size={11} /> : <Check size={13} />}
    </button>
  );
}

export function DateChip({ date, done }: { date: string; done?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-1 text-[11px]', !done && isLate(date) ? 'font-medium text-bad' : 'text-muted')}>
      <CalendarDays size={11} /> {dayLabel(date)}
    </span>
  );
}

/** Une tâche dans une liste. */
export function TaskRow({ item, project, story, onOpen }: { item: Item; project?: Project; story?: Item; onOpen: () => void }) {
  const { update } = useItemActions();
  const done = item.status === 'fait';
  return (
    <div role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
      className="group flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 transition hover:bg-panel-2">
      <div className="pt-0.5"><StatusBox item={item} onToggle={() => update.mutate({ id: item.id, status: done ? 'a_faire' : 'fait' })} /></div>
      <div className="min-w-0 flex-1">
        <div className={cx('text-sm leading-snug', done ? 'text-muted line-through' : 'text-text')}>{item.title}</div>
        {(item.dueDate || project || story || item.description || item.status === 'en_cours' || item.status === 'a_verifier' || item.status === 'a_valider' || item.status === 'en_pause') && (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
            {item.status === 'en_cours' && <span className="text-[11px] font-medium text-hud">En cours</span>}
            {item.status === 'a_verifier' && <span className="text-[11px] font-medium text-warn">À vérifier</span>}
            {item.status === 'a_valider' && <span className="text-[11px] font-medium text-[#a78bfa]">À valider</span>}
            {item.status === 'en_pause' && <span className="text-[11px] font-medium text-faint">En pause</span>}
            {item.dueDate && <DateChip date={item.dueDate} done={done} />}
            {project && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                <span className="size-2 rounded-full" style={{ background: project.color }} /> {project.name}
              </span>
            )}
            {story && <span className="inline-flex items-center gap-1 text-[11px] text-muted"><Layers size={11} /> {story.title}</span>}
            {item.description && <span className="truncate text-[11px] text-muted/80">{item.description.split('\n')[0]}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

/** Saisie rapide : un titre, Entrée. Une date en option (elle part alors dans Todo). */
export function QuickAdd({ projectId, projects, parentId, allowStory, placeholder }: {
  projectId?: string; projects?: Project[]; parentId?: string | null; allowStory?: boolean; placeholder?: string;
}) {
  const { create } = useItemActions();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const descRef = useRef<HTMLTextAreaElement>(null);
  const [date, setDate] = useState<string | null>(null);
  const [story, setStory] = useState(false);
  const [target, setTarget] = useState(projectId ?? projects?.[0]?.id ?? '');
  useEffect(() => { if (projectId) setTarget(projectId); }, [projectId]);
  const send = () => {
    const t = title.trim();
    if (!t || !target) return;
    create.mutate({ projectId: target, title: t, description: description.trim(), kind: story ? 'story' : 'tache', parentId: story ? null : parentId ?? null, dueDate: story ? null : date },
      { onSuccess: () => { setTitle(''); setDescription(''); } });
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        {projects && !projectId && (
          <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Projet"
            className="h-10 max-w-44 shrink-0 rounded-lg border border-line bg-panel-2 px-2 text-sm text-text outline-none focus:border-hud/60">
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); send(); }
            // Tab : droit dans la description (sinon le focus irait au bouton)
            if (e.key === 'Tab' && !e.shiftKey && title.trim()) { e.preventDefault(); descRef.current?.focus(); }
          }}
          placeholder={placeholder ?? (story ? 'Nouvelle story…' : 'Nouvelle tâche…')}
          className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-panel-2 px-3 text-sm text-text outline-none focus:border-hud/60" />
        <button type="button" className="btn btn-primary h-10 shrink-0" disabled={!title.trim() || create.isPending} onClick={send}>
          <Plus size={14} /> Ajouter
        </button>
      </div>
      {/* le contexte : apparaît dès qu'on tape un titre (Tab pour y aller, Ctrl / ⌘ + Entrée pour ajouter) */}
      {(title.trim() || description) && (
        <textarea ref={descRef} value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={20_000}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }}
          placeholder="Description (facultative) : le contexte, ce qu’il faut faire, ce qui compte pour que ce soit fini…"
          aria-label="Description"
          className="min-h-20 w-full resize-y rounded-lg border border-line bg-panel-2 p-3 text-sm leading-relaxed text-text outline-none focus:border-hud/60" />
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        {allowStory && (
          <Chip on={story} onClick={() => setStory((s) => !s)}><Layers size={11} /> Story</Chip>
        )}
        {!story && quickDates().map((d) => (
          <Chip key={d.value} on={date === d.value} onClick={() => setDate((x) => (x === d.value ? null : d.value))}><CalendarDays size={11} /> {d.label}</Chip>
        ))}
        {!story && date && <span className="text-[11px] text-muted">→ ira aussi dans Todo</span>}
        {title.trim() && <span className="ml-auto hidden text-[11px] text-muted sm:inline">Entrée : ajouter · Tab : description · {MOD} + Entrée depuis la description</span>}
      </div>
    </div>
  );
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className={cx('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] transition',
        on ? 'border-hud/60 bg-hud/15 text-hud' : 'border-line text-muted hover:text-text')}>
      {children}
    </button>
  );
}

/** La fiche d'une tâche ou d'une story : tout s'enregistre au fil de l'eau. */
export function ItemSheet({ item, stories, tasks = [], onOpen, onClose }: { item: Item; stories: Item[]; tasks?: Item[]; onOpen?: (id: string) => void; onClose: () => void }) {
  const { update, remove } = useItemActions();
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description);
  const saved = useRef({ title: item.title, description: item.description });
  useEffect(() => { setTitle(item.title); setDescription(item.description); saved.current = { title: item.title, description: item.description }; }, [item.id, item.title, item.description]);
  const patch = (p: Partial<Item>) => update.mutate({ id: item.id, ...p });
  const saveText = () => {
    const t = title.trim(), d = description.trim();
    const p: Partial<Item> = {};
    if (t && t !== saved.current.title) p.title = t;
    if (d !== saved.current.description) p.description = d;
    if (Object.keys(p).length) { saved.current = { title: p.title ?? saved.current.title, description: p.description ?? saved.current.description }; patch(p); }
  };
  const close = () => { saveText(); onClose(); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const isStory = item.kind === 'story';
  const dates = quickDates();
  // Le titre s'affiche en entier : le champ grandit avec son texte (et sa largeur), jamais coupé ni écrasé.
  const titleRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    const fit = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`; };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [title]);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/40 backdrop-blur-[2px]" onClick={close}>
      <aside className="flex h-full w-full max-w-lg flex-col gap-4 overflow-y-auto border-l border-line bg-bg p-5 shadow-2xl *:shrink-0" onClick={(e) => e.stopPropagation()}
        role="dialog" aria-label={isStory ? 'Story' : 'Tâche'}>
        {/* *:shrink-0 : une story aux nombreuses tâches fait défiler la fiche au lieu d'écraser le titre */}
        <div className="flex items-center gap-2">
          <span className="label !text-hud/80">{isStory ? <><Layers size={11} className="mr-1 inline" />Story</> : <><ListChecks size={11} className="mr-1 inline" />Tâche</>}</span>
          {item.todoId && <span className="rounded-full border border-hud/40 px-2 py-0.5 text-[10px] text-hud">dans Todo</span>}
          {(item.kind === 'story' ? item.status !== 'fait' : item.status === 'a_faire') && <span className="ml-auto"><LaunchButton projectId={item.projectId} item={item} /></span>}
          <button type="button" className={cx(item.status === 'fait' && 'ml-auto', 'text-muted hover:text-text')} onClick={close} aria-label="Fermer"><X size={18} /></button>
        </div>

        <textarea ref={titleRef} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={saveText} rows={1} aria-label="Titre" maxLength={300}
          className="w-full resize-none overflow-hidden break-words bg-transparent font-display text-xl leading-snug text-text outline-none" />
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} onBlur={saveText} rows={8} aria-label="Description"
          placeholder="Description : le contexte, ce qu’il faut faire, ce qui compte pour que ce soit fini…"
          className="min-h-40 w-full resize-y rounded-lg border border-line bg-panel-2 p-3 text-sm leading-relaxed text-text outline-none focus:border-hud/60" />

        <Field label="Où ça en est">
          {/* six statuts : sur mobile, ils défilent plutôt que de déborder ; la marge de fin (w-max + pr-3) garde
              « En pause », le dernier, décollé du bord droit une fois défilé */}
          <div className="max-w-full overflow-x-auto">
            <div className="w-max pr-3">
              <Segmented<Status> label="Statut" value={item.status} onChange={(s) => patch({ status: s })}
                options={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
            </div>
          </div>
          <span className="text-[11px] text-muted">{isStory && tasks.length ? 'Une story suit ses tâches : une à vérifier → à vérifier, une en cours → en cours, toutes faites → faite. Les tâches en pause ne comptent pas ; toutes en pause → en pause.' : STATUS_HINT[item.status]}</span>
        </Field>

        {isStory && (
          <Field label={`Ses tâches${tasks.length ? ` (${tasks.filter((t) => t.status === 'fait').length}/${tasks.length} faites)` : ''}`}>
            {tasks.length > 0 && <div className="-mx-2 flex flex-col">{tasks.map((t) => <TaskRow key={t.id} item={t} onOpen={() => onOpen?.(t.id)} />)}</div>}
            <QuickAdd projectId={item.projectId} parentId={item.id} placeholder="Ajouter une tâche à cette story…" />
          </Field>
        )}

        <Thread item={item} />

        {!isStory && (
          <Field label="Pour quand" hint={item.dueDate ? 'Datée : elle est aussi dans Todo.' : 'Sans date : elle attend ici, Todo ne la voit pas.'}>
            <div className="flex flex-wrap items-center gap-1.5">
              {dates.map((d) => <Chip key={d.value} on={item.dueDate === d.value} onClick={() => patch({ dueDate: d.value })}>{d.label}</Chip>)}
              <input type="date" value={item.dueDate ?? ''} onChange={(e) => patch({ dueDate: e.target.value || null })} aria-label="Date"
                className="h-7 rounded-full border border-line bg-panel-2 px-2.5 text-[11px] text-text outline-none focus:border-hud/60" />
              {item.dueDate && <Chip on={false} onClick={() => patch({ dueDate: null })}>Sans date</Chip>}
            </div>
          </Field>
        )}

        {!isStory && stories.length > 0 && (
          <Field label="Story">
            <select value={item.parentId ?? ''} onChange={(e) => patch({ parentId: e.target.value || null })} aria-label="Story"
              className="h-9 w-full rounded-lg border border-line bg-panel-2 px-2 text-sm text-text outline-none focus:border-hud/60">
              <option value="">Aucune</option>
              {stories.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          </Field>
        )}

        <div className="mt-auto flex items-center gap-2 border-t border-line pt-4 text-[11px] text-muted">
          Créée le {new Date(item.createdAt).toLocaleDateString('fr-FR')}
          {item.doneAt && <> · faite le {new Date(item.doneAt).toLocaleDateString('fr-FR')}</>}
          <button type="button" className="btn ml-auto !text-bad" onClick={() => {
            if (window.confirm(isStory ? 'Supprimer cette story ? Ses tâches restent, sans story.' : 'Supprimer cette tâche ?')) remove.mutate(item.id, { onSuccess: onClose });
          }}><Trash2 size={13} /> Supprimer</button>
        </div>
      </aside>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-muted">{hint}</span>}
    </div>
  );
}

/** Les questions d'un agent et les réponses d'Aymeric. Répondre à une tâche « à vérifier » la remet « à faire » : le travail reprend. */
function Thread({ item }: { item: Item }) {
  const { comment } = useItemActions();
  const [text, setText] = useState('');
  const waiting = item.status === 'a_verifier';
  const send = (status?: Status) => {
    const t = text.trim();
    if (!t) return;
    comment.mutate({ id: item.id, text: t, status }, { onSuccess: () => setText('') });
  };
  if (!item.comments.length && !waiting) {
    return (
      <Field label="Questions et réponses">
        <Reply text={text} setText={setText} pending={comment.isPending} placeholder="Une précision pour l’agent qui la prendra…" onSend={() => send()} />
      </Field>
    );
  }
  return (
    <Field label="Questions et réponses">
      <ol className="flex flex-col gap-2">
        {item.comments.map((c) => {
          const me = c.author === 'Aymeric';
          return (
            <li key={c.id} className={cx('rounded-lg border p-2.5 text-sm', me ? 'ml-6 border-hud/30 bg-hud/5' : 'mr-6 border-warn/30 bg-warn/5')}>
              <div className="mb-1 flex items-center gap-2 text-[11px] text-muted">
                <b className={me ? 'text-hud' : 'text-warn'}>{c.author}</b>
                {new Date(c.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </div>
              <p className="whitespace-pre-wrap leading-relaxed text-text">{c.text}</p>
            </li>
          );
        })}
      </ol>
      <Reply text={text} setText={setText} pending={comment.isPending} placeholder={waiting ? 'Ta réponse…' : 'Un message…'}
        onSend={() => send(waiting ? 'a_faire' : undefined)} primary={waiting ? 'Répondre et remettre à faire' : 'Envoyer'}
        secondary={waiting ? { label: 'Répondre seulement', onClick: () => send() } : undefined} />
    </Field>
  );
}

function Reply({ text, setText, pending, placeholder, onSend, primary = 'Envoyer', secondary }: {
  text: string; setText: (t: string) => void; pending: boolean; placeholder: string; onSend: () => void; primary?: string; secondary?: { label: string; onClick: () => void };
}) {
  return (
    <div className="flex flex-col gap-2">
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder={placeholder} aria-label="Message"
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSend(); } }}
        className="min-h-20 w-full resize-y rounded-lg border border-line bg-panel-2 p-2.5 text-sm text-text outline-none focus:border-hud/60" />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary" disabled={!text.trim() || pending} onClick={onSend}>{primary}</button>
        {secondary && <button type="button" className="btn" disabled={!text.trim() || pending} onClick={secondary.onClick}>{secondary.label}</button>}
        <span className="ml-auto text-[11px] text-faint">{MOD} + Entrée</span>
      </div>
    </div>
  );
}
