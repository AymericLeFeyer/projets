// L'API : projets, tâches et stories, état de la liaison avec Todo.
// Les agents du QG s'en servent aussi : lister les tâches ouvertes d'un projet, en ajouter, les passer « en cours » / « fait ».
import { z } from 'zod';
import { route, fields, parse, notFound, bad, Raw } from './http.ts';
import {
  addComment, deleteItem, getItem, getProject, getProjectIcon, listItems, listProjects, newId, nextItemPosition, nextProjectPosition,
  removeProjectIcon, saveItem, saveProject, setProjectIcon, type Icon,
} from './db.ts';
import { readDataUrl, siteIcon } from './icons.ts';
import { forget, pullSoon, push, state } from './todo.ts';
import { launchText, sendToQg } from './qg.ts';
import { STATUSES, type Item, type Project } from '../shared/types.ts';

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ').nullable();
const TEXT = (max: number) => z.string().trim().max(max);
const URL_ = z.union([z.url({ protocol: /^https?$/ }).max(300), z.literal('').transform(() => null), z.null()]);

const PROJECT = {
  name: TEXT(80).min(1, 'Donne un nom au projet'),
  description: TEXT(2000).default(''),
  color: z.string().regex(/^#[0-9a-f]{6}$/i, 'Couleur attendue en #rrggbb').default('#5fd4ff'),
  folder: TEXT(200).nullable().default(null),
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'Dépôt attendu en propriétaire/nom').nullable().default(null),
  url: URL_.default(null),
  archived: z.boolean().default(false),
  favorite: z.boolean().default(false),
};
const ITEM = {
  projectId: z.string().min(1).max(80),
  title: TEXT(300).min(1, 'Donne un titre'),
  description: TEXT(20_000).default(''),
  kind: z.enum(['tache', 'story']).default('tache'),
  parentId: z.string().max(80).nullable().default(null),
  status: z.enum(STATUSES).default('a_faire'),
  dueDate: DATE.default(null),
  position: z.number().finite().optional(),
};

const slugify = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'projet';

function checkParent(item: Pick<Item, 'projectId' | 'parentId' | 'kind' | 'id'>) {
  if (!item.parentId) return;
  const parent = getItem(item.parentId);
  if (!parent || parent.kind !== 'story' || parent.projectId !== item.projectId) throw bad('La story choisie n’est pas dans ce projet');
  if (item.kind === 'story') throw bad('Une story ne se range pas dans une autre');
  if (parent.id === item.id) throw bad('Une tâche ne se range pas en elle-même');
}

// ── projets ──
route('GET', '/api/projects', async () => { await pullSoon(); return listProjects(); });

route('POST', '/api/projects', ({ body }) => {
  const f = fields(PROJECT, body);
  let id = slugify(f.name!), n = 2;
  while (getProject(id)) id = `${slugify(f.name!)}-${n++}`;
  return saveProject({ id, ...(f as Omit<Project, 'id' | 'position' | 'createdAt' | 'iconAt'>), position: nextProjectPosition(), createdAt: new Date().toISOString() });
});

route('GET', '/api/projects/:id', async ({ params }) => {
  const project = getProject(params.id!);
  if (!project) throw notFound();
  await pullSoon();
  return { project, items: listItems({ project: project.id }) };
});

route('PATCH', '/api/projects/:id', ({ params, body }) => {
  const project = getProject(params.id!);
  if (!project) throw notFound();
  return saveProject({ ...project, ...fields(PROJECT, body, true) } as Project);
});

// ── l'icône d'un projet : l'image glissée, sinon celle de son site ; 404 = l'interface montre une icône neutre ──
/** Une image ne doit jamais rien exécuter, même un SVG ouvert seul dans un onglet. */
const iconResponse = (icon: Icon) => new Raw(icon.type, icon.data, {
  'cache-control': 'private, max-age=3600',
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
});

route('GET', '/api/projects/:id/icon', async ({ params }) => {
  const project = getProject(params.id!);
  if (!project) throw notFound();
  const own = getProjectIcon(project.id);
  if (own) return iconResponse(own);
  const site = project.url ? await siteIcon(project.url) : null;
  if (!site) throw notFound();
  return iconResponse(site);
});

/** `{image: "data:image/png;base64,…"}` : PNG, JPG ou SVG, 1 Mo au plus (l'interface la recadre en carré avant). */
route('PUT', '/api/projects/:id/icon', ({ params, body }) => {
  const project = getProject(params.id!);
  if (!project) throw notFound();
  const icon = readDataUrl(parse(z.string().max(2_000_000, 'Image trop lourde : 1 Mo au plus'), body.image, 'image'));
  if (typeof icon === 'string') throw bad(icon);
  setProjectIcon(project.id, icon);
  return getProject(project.id)!;
});

/** Retirer l'image : le projet reprend l'icône de son site. */
route('DELETE', '/api/projects/:id/icon', ({ params }) => {
  const project = getProject(params.id!);
  if (!project) throw notFound();
  removeProjectIcon(project.id);
  return getProject(project.id)!;
});

// ── tâches et stories ──
/** `?project=qg-aylabs&status=open|done|all&kind=tache|story` : ce que les agents lisent. */
route('GET', '/api/items', async ({ query }) => {
  await pullSoon();
  const status = parse(z.enum(['open', 'done', 'all']).default('open'), query.get('status') ?? undefined, 'status');
  const kind = parse(z.enum(['tache', 'story']).optional(), query.get('kind') ?? undefined, 'kind');
  const project = query.get('project') ?? undefined;
  if (project && !getProject(project)) throw notFound();
  return listItems({ project, status, kind });
});

route('GET', '/api/items/:id', ({ params }) => getItem(params.id!) ?? (() => { throw notFound(); })());

route('POST', '/api/items', async ({ body }) => {
  const f = fields(ITEM, body);
  if (!getProject(f.projectId!)) throw bad('Projet inconnu');
  const now = new Date().toISOString();
  const item: Item = {
    comments: [], id: newId(), projectId: f.projectId!, parentId: f.parentId ?? null, kind: f.kind!, title: f.title!, description: f.description!,
    status: f.status!, dueDate: f.kind === 'story' ? null : f.dueDate ?? null, todoId: null,
    position: f.position ?? nextItemPosition(f.projectId!), createdAt: now, updatedAt: now, doneAt: f.status === 'fait' ? now : null,
  };
  checkParent(item);
  return push(saveItem(item));
});

route('PATCH', '/api/items/:id', async ({ params, body }) => {
  const cur = getItem(params.id!);
  if (!cur) throw notFound();
  const f = fields(ITEM, body, true);
  if (f.projectId && !getProject(f.projectId)) throw bad('Projet inconnu');
  const now = new Date().toISOString();
  const next: Item = { ...cur, ...f, comments: cur.comments, updatedAt: now } as Item;
  if (f.projectId && f.projectId !== cur.projectId && !('parentId' in body)) next.parentId = null;
  if (next.kind === 'story') next.dueDate = null;
  next.doneAt = next.status === 'fait' ? (cur.doneAt ?? now) : null;
  checkParent(next);
  return push(saveItem(next));
});

route('DELETE', '/api/items/:id', async ({ params }) => {
  const cur = getItem(params.id!);
  if (!cur) throw notFound();
  await forget(cur);
  deleteItem(cur.id);
  return { ok: true };
});

/**
 * Une question ou une réponse sur une tâche. `{author, text, status?}` : un agent pose ses questions (et la passe
 * « à vérifier ») ; Aymeric répond (et la remet « à faire » pour que le travail reprenne).
 */
route('POST', '/api/items/:id/comments', async ({ params, body }) => {
  const cur = getItem(params.id!);
  if (!cur) throw notFound();
  const f = fields({ author: TEXT(60).min(1).default('Aymeric'), text: TEXT(20_000).min(1, 'Écris quelque chose'), status: z.enum(STATUSES).optional() }, body);
  addComment(cur.id, f.author!, f.text!);
  if (f.status && f.status !== cur.status) {
    const now = new Date().toISOString();
    return push(saveItem({ ...cur, status: f.status, doneAt: f.status === 'fait' ? (cur.doneAt ?? now) : null, updatedAt: now }));
  }
  return getItem(cur.id)!;
});

// ── lancer le travail : le Chef de projet du QG prend la main ──
/** `{projectId}` : toutes les tâches à faire du projet ; `{projectId, itemId}` : cette tâche (ou cette story) seulement. */
route('POST', '/api/launch', async ({ body }) => {
  const f = fields({ projectId: z.string().min(1).max(80), itemId: z.string().max(80).nullable().default(null) }, body);
  const project = getProject(f.projectId!);
  if (!project) throw bad('Projet inconnu');
  const item = f.itemId ? getItem(f.itemId) : undefined;
  if (f.itemId && (!item || item.projectId !== project.id)) throw bad('Cette tâche n’est pas dans ce projet');
  const text = launchText(project, item ?? undefined);
  return { ...(await sendToQg(text)), text };
});

// ── liaison avec Todo ──
route('GET', '/api/sync', () => state);
route('POST', '/api/sync', async () => { await pullSoon(true); return state; });
