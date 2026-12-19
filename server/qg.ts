// « Lancer » : Projets envoie une demande au Chef de projet du QG, qui confie le travail au Développeur
// (comme un « dépile » envoyé depuis le labo ou Telegram). L'échange se suit dans le QG ; le moteur du Mac passe
// ensuite les tâches « à valider » ou « à vérifier » ici, par l'API.
import { QG_URL } from './config.ts';
import { getItem, listItems } from './db.ts';
import { bad } from './http.ts';
import type { Item, Project } from '../shared/types.ts';

/** La fin de chaque demande : la même consigne qu'Aymeric donne à la main. */
const RULES = 'Fais chaque tâche que tu peux faire seul. Pour celles qui bloquent (décision, accès ou token manquant), écris dans la tâche une analyse avec les options, ta recommandation et la question pour moi, puis passe-la « à vérifier ». Rends compte de chaque tâche reçue.';

/** Le texte envoyé au Chef de projet : tout le projet, une story, ou une seule tâche. */
export function launchText(project: Project, item?: Item): string {
  if (!item) {
    const todo = listItems({ project: project.id, kind: 'tache' }).filter((i) => i.status === 'a_faire');
    if (!todo.length) throw bad('Aucune tâche « à faire » dans ce projet');
    return `Dans le projet « ${project.name} », dépile toutes les tâches « à faire » de toutes les stories (${todo.length}). ${RULES}`;
  }
  if (item.status === 'fait') throw bad('Cette tâche est déjà faite');
  if (item.kind === 'story') {
    const todo = listItems({ project: project.id, kind: 'tache' }).filter((i) => i.parentId === item.id && i.status === 'a_faire');
    if (!todo.length) throw bad('Aucune tâche « à faire » dans cette story');
    return `Dans le projet « ${project.name} », dépile la story « ${item.title} » (${todo.length} tâche${todo.length > 1 ? 's' : ''}). ${RULES}`;
  }
  // seules les tâches « à faire » partent : « à vérifier » attend ta réponse, « en cours » et « à valider » sont déjà prises
  if (item.status !== 'a_faire') throw bad('Seule une tâche « à faire » peut être lancée');
  const story = item.parentId ? getItem(item.parentId) : null;
  return `Dans le projet « ${project.name} »${story ? `, story « ${story.title} »` : ''} : fais la tâche « ${item.title} ». ${RULES}`;
}

/**
 * Envoie la demande au QG (`POST /api/agents/chef-projet/talk`). Le Chef de projet répond puis passe la main au
 * Développeur : ça prend des minutes. On attend seulement de savoir que le QG l'a prise (ou refusée tout de suite),
 * la suite se lit dans le QG.
 */
export async function sendToQg(text: string, wait = 8_000): Promise<{ sent: true }> {
  const req = fetch(`${QG_URL}/api/agents/chef-projet/talk`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, mode: 'reply' }),
    signal: AbortSignal.timeout(15 * 60_000),
  }).then(async (res) => {
    if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || `QG : erreur ${res.status}`);
  });
  const early = await Promise.race([
    req.then(() => null, (e: Error) => e),
    new Promise<'en-route'>((r) => setTimeout(() => r('en-route'), wait).unref()),
  ]);
  if (early instanceof Error) throw bad(`Le QG n’a pas pris la demande : ${early.message}`);
  if (early === 'en-route') req.catch((e: Error) => console.error(`QG, demande « ${text.slice(0, 80)} » : ${e.message}`));
  return { sent: true };
}
