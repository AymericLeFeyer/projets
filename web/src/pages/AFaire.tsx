// Toutes les tâches ouvertes, tous projets confondus : en retard, aujourd'hui, à venir, puis celles qui attendent (sans date).
import { useSearchParams } from 'react-router';
import { Empty, PageHeader, Panel } from 'vibe-design';
import { today, type Item } from '@shared/types';
import { useOpenTasks, useProjects } from '@/lib/queries';
import { ItemSheet, TaskRow } from '@/components/items';
import { SyncChip } from '@/components/SyncChip';
import { dayLabel } from '@/lib/dates';

export function AFaire() {
  const { data: tasks } = useOpenTasks();
  const { data: projects } = useProjects();
  const [params, setParams] = useSearchParams();
  if (!tasks || !projects) return <Empty>Chargement…</Empty>;
  const t = today();
  const todo = tasks.filter((x) => x.status !== 'a_verifier' && x.status !== 'a_valider' && x.status !== 'en_pause');
  const byProject = (id: string) => projects.find((p) => p.id === id);
  const byDate = (a: Item, b: Item) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || a.position - b.position;
  const late = todo.filter((x) => x.dueDate && x.dueDate < t).sort(byDate);
  const now = todo.filter((x) => x.dueDate === t || (!x.dueDate && x.status === 'en_cours')).sort(byDate);
  const soon = todo.filter((x) => x.dueDate && x.dueDate > t).sort(byDate);
  const check = tasks.filter((x) => x.status === 'a_verifier');
  const validate = tasks.filter((x) => x.status === 'a_valider');
  const waiting = tasks.filter((x) => !x.dueDate && x.status === 'a_faire');
  const current = tasks.find((x) => x.id === params.get('t'));
  const open = (id: string | null) => setParams(id ? { t: id } : {}, { replace: true });
  const list = (items: Item[], showDay = false) => (
    <div className="-mx-2 flex flex-col">
      {items.map((x) => (
        <div key={x.id}>
          {showDay && x.dueDate !== items[items.indexOf(x) - 1]?.dueDate && <div className="label mb-0.5 mt-2 px-2">{dayLabel(x.dueDate!)}</div>}
          <TaskRow item={x} project={byProject(x.projectId)} onOpen={() => open(x.id)} />
        </div>
      ))}
    </div>
  );
  // celles qui attendent, rangées par projet
  const groups = projects.map((p) => ({ p, items: waiting.filter((x) => x.projectId === p.id) })).filter((g) => g.items.length);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader kicker="Projets" title="À faire" right={<SyncChip />} />
      {check.length > 0 && <Panel title="À vérifier : des questions pour toi" accent="var(--warn)">{list(check)}</Panel>}
      {validate.length > 0 && <Panel title="À valider : fini par un agent, à regarder" accent="#a78bfa">{list(validate)}</Panel>}
      {late.length > 0 && <Panel title="En retard" accent="var(--bad)">{list(late)}</Panel>}
      <Panel title="Aujourd’hui">{now.length ? list(now) : <Empty>Rien de prévu aujourd’hui.</Empty>}</Panel>
      {soon.length > 0 && <Panel title="À venir">{list(soon, true)}</Panel>}
      <Panel title="En attente (sans date)">
        {groups.length ? (
          <div className="flex flex-col gap-3">
            {groups.map(({ p, items }) => (
              <div key={p.id}>
                <div className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold text-text"><span className="size-2 rounded-full" style={{ background: p.color }} />{p.name}</div>
                <div className="-mx-2 flex flex-col">{items.map((x) => <TaskRow key={x.id} item={x} onOpen={() => open(x.id)} />)}</div>
              </div>
            ))}
          </div>
        ) : <Empty>Aucune tâche en attente.</Empty>}
      </Panel>
      {current && <ItemSheet item={current} stories={[]} onClose={() => open(null)} />}
    </div>
  );
}
