// La liaison avec Todo, contre un faux Todo (mêmes formes de réponse que la vraie API) : sans date rien ne part, une date envoie la tâche, Todo répond en retour.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Item, Project, ProjectSummary } from '../shared/types.ts';

interface FakeTask { id: string; title: string; notes: string | null; dueDate: string | null; completedAt: string | null; externalId: string | null; link?: string | null; tags?: string[] }
const tasks = new Map<string, FakeTask>();
const talks: { text: string; mode: string }[] = [];
let n = 0;
const fake = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    const url = new URL(req.url!, 'http://x');
    const body = raw ? JSON.parse(raw) as Record<string, unknown> : {};
    const send = (code: number, data?: unknown) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(data === undefined ? '' : JSON.stringify(data)); };
    const m = /^\/api\/tasks\/([\w-]+)$/.exec(url.pathname);
    if (req.method === 'GET' && url.pathname === '/api/tasks') {
      const prefix = url.searchParams.get('external') ?? '';
      return send(200, { tasks: [...tasks.values()].filter((t) => t.externalId?.startsWith(prefix)) });
    }
    if (req.method === 'POST' && url.pathname === '/api/tasks') {
      const existing = [...tasks.values()].find((t) => t.externalId === body.externalId);
      if (existing) return send(200, existing);
      const t: FakeTask = { id: `t${++n}`, title: body.title as string, notes: (body.notes as string) ?? null, dueDate: (body.dueDate as string) ?? null,
        completedAt: null, externalId: (body.externalId as string) ?? null, link: body.link as string, tags: body.tags as string[] };
      tasks.set(t.id, t);
      return send(201, t);
    }
    if (m && req.method === 'PATCH') {
      const t = tasks.get(m[1]!);
      if (!t) return send(404, { error: 'absente' });
      Object.assign(t, { title: body.title ?? t.title, notes: 'notes' in body ? body.notes : t.notes, dueDate: 'dueDate' in body ? body.dueDate : t.dueDate });
      if ('completed' in body) t.completedAt = body.completed ? new Date().toISOString() : null;
      return send(200, t);
    }
    if (m && req.method === 'DELETE') return send(tasks.delete(m[1]!) ? 204 : 404);
    // le QG : « Lancer » parle au Chef de projet
    if (req.method === 'POST' && url.pathname === '/api/agents/chef-projet/talk') {
      if (String(body.text).includes('refuse')) return send(503, { error: 'Le moteur du Mac n’est pas connecté' });
      talks.push(body as { text: string; mode: string });
      return send(200, { ask: { id: 'a1', status: 'working' }, url: null });
    }
    // un faux site, pour son icône
    if (req.method === 'GET' && url.pathname === '/site/icon.svg') { res.writeHead(200, { 'content-type': 'image/svg+xml' }); return res.end(SITE_SVG); }
    if (req.method === 'GET' && url.pathname === '/site/favicon.ico') { res.writeHead(200, { 'content-type': 'image/x-icon' }); return res.end(Buffer.from([0, 0, 1, 0, 1, 0])); }
    // une appli sans icon.svg : sa page d'accueil répond à toutes les adresses
    if (req.method === 'GET' && url.pathname.startsWith('/spa/')) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<html><link rel="icon" href="/site/favicon.ico"></html>'); }
    send(404, {});
  });
});
const SITE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

type Call = (method: string, path: string, body?: Record<string, unknown>) => Promise<unknown>;
let call: Call;
let pull: () => Promise<void>;

before(async () => {
  await new Promise<void>((r) => fake.listen(0, '127.0.0.1', r));
  process.env.TODO_URL = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  process.env.QG_URL = process.env.TODO_URL;
  process.env.PUBLIC_URL = 'https://projets.test';
  delete process.env.NO_SYNC;
  const { routes } = await import('../server/http.ts');
  await import('../server/routes.ts');
  ({ pull } = await import('../server/todo.ts'));
  call = async (method, path, body = {}) => {
    const url = new URL(path, 'http://x');
    for (const r of routes) {
      const m = r.method === method && r.re.exec(url.pathname);
      if (m) return r.handler({ params: { ...m.groups }, body, query: url.searchParams });
    }
    throw new Error(`pas de route ${method} ${path}`);
  };
});
after(() => { fake.close(); });

test('au premier démarrage, tous les projets sont là', async () => {
  const projects = await call('GET', '/api/projects') as ProjectSummary[];
  assert.ok(projects.length >= 20);
  for (const id of ['qg-aylabs', 'todo', 'projets', 'aylabs-creator-studio']) assert.ok(projects.some((p) => p.id === id), id);
});

test('sans date, la tâche reste ici ; avec une date, elle part dans Todo (tag du projet, lien vers sa fiche)', async () => {
  const idea = await call('POST', '/api/items', { projectId: 'qg-aylabs', title: 'Enlever la bibliothèque', description: 'Salle des serveurs' }) as Item;
  assert.equal(idea.todoId, null);
  assert.equal(tasks.size, 0);

  const dated = await call('PATCH', `/api/items/${idea.id}`, { dueDate: '2026-12-18' }) as Item;
  assert.ok(dated.todoId);
  const t = tasks.get(dated.todoId!)!;
  assert.equal(t.title, 'Enlever la bibliothèque');
  assert.equal(t.notes, 'Salle des serveurs');
  assert.deepEqual(t.tags, ['QG AyLabs']);
  assert.equal(t.externalId, `projets:${idea.id}`);
  assert.equal(t.link, `https://projets.test/p/qg-aylabs?t=${idea.id}`);

  // renommée ici → renommée dans Todo
  await call('PATCH', `/api/items/${idea.id}`, { title: 'Enlever la bibliothèque du fond' });
  assert.equal(tasks.get(dated.todoId!)!.title, 'Enlever la bibliothèque du fond');

  // date retirée ici → la jumelle quitte Todo, la tâche reste
  const undated = await call('PATCH', `/api/items/${idea.id}`, { dueDate: null }) as Item;
  assert.equal(undated.todoId, null);
  assert.equal(tasks.size, 0);
});

test('ce qui se passe dans Todo revient : cochée, décalée, supprimée', async () => {
  const item = await call('POST', '/api/items', { projectId: 'todo', title: 'Filtre external', dueDate: '2026-12-18' }) as Item;
  const t = tasks.get(item.todoId!)!;
  t.completedAt = new Date().toISOString(); t.dueDate = '2026-12-19';
  await pull();
  let back = await call('GET', `/api/items/${item.id}`) as Item;
  assert.equal(back.status, 'fait');
  assert.equal(back.dueDate, '2026-12-19');
  assert.ok(back.doneAt);

  t.completedAt = null;
  await pull();
  back = await call('GET', `/api/items/${item.id}`) as Item;
  assert.equal(back.status, 'a_faire');

  tasks.delete(t.id);
  await pull();
  back = await call('GET', `/api/items/${item.id}`) as Item;
  assert.equal(back.todoId, null);
  assert.equal(back.dueDate, null, 'supprimée de Todo : elle revient ici, sans date');
});

test('une story ne va jamais dans Todo et regroupe des tâches du même projet', async () => {
  const story = await call('POST', '/api/items', { projectId: 'qg-aylabs', title: 'Le labo', kind: 'story', dueDate: '2026-12-18' }) as Item;
  assert.equal(story.dueDate, null);
  assert.equal(story.todoId, null);
  const child = await call('POST', '/api/items', { projectId: 'qg-aylabs', title: 'Bulles plus grandes', parentId: story.id }) as Item;
  assert.equal(child.parentId, story.id);
  await assert.rejects(call('POST', '/api/items', { projectId: 'todo', title: 'x', parentId: story.id }), /pas dans ce projet/);
  const open = await call('GET', '/api/items?project=qg-aylabs&status=open') as Item[];
  assert.ok(open.some((i) => i.id === child.id));
});

test('Todo injoignable : la tâche est enregistrée quand même, et repart à la synchro suivante', async () => {
  const url = process.env.TODO_URL;
  fake.close();
  const item = await call('POST', '/api/items', { projectId: 'people', title: 'Anniversaire', dueDate: '2026-12-20' }) as Item;
  assert.equal(item.todoId, null);
  const sync = await call('GET', '/api/sync') as { ok: boolean };
  assert.equal(sync.ok, false);
  await new Promise<void>((r) => fake.listen(Number(new URL(url!).port), '127.0.0.1', r));
  await pull();
  const back = await call('GET', `/api/items/${item.id}`) as Item;
  assert.ok(back.todoId);
});

test('à vérifier : un agent pose ses questions, Aymeric répond et la remet à faire ; Todo la garde ouverte', async () => {
  const t = await call('POST', '/api/items', { projectId: 'todo', title: 'Ajouter un mode sombre', dueDate: '2030-01-02' }) as Item;
  const asked = await call('POST', `/api/items/${t.id}/comments`, { author: 'Développeur', text: 'Quelle couleur de fond ?', status: 'a_verifier' }) as Item;
  assert.equal(asked.status, 'a_verifier');
  assert.equal(asked.comments.length, 1);
  assert.equal(asked.comments[0]!.author, 'Développeur');
  const asking = (await call('GET', '/api/projects') as ProjectSummary[]).find((p) => p.id === 'todo')!;
  assert.equal(asking.verify, 1, 'le filtre « à vérifier » de la page Projets la compte');
  await pull();
  assert.equal(((await call('GET', `/api/items/${t.id}`)) as Item).status, 'a_verifier', 'la synchro ne la remet pas à faire');
  assert.equal([...tasks.values()].find((x) => x.externalId === `projets:${t.id}`)!.completedAt, null);
  const answered = await call('POST', `/api/items/${t.id}/comments`, { text: 'Bleu nuit.', status: 'a_faire' }) as Item;
  assert.equal(answered.status, 'a_faire');
  assert.deepEqual(answered.comments.map((c) => c.author), ['Développeur', 'Aymeric']);
  const summary = (await call('GET', '/api/projects') as ProjectSummary[]).find((p) => p.id === 'todo')!;
  assert.equal(summary.check, 0);
  assert.equal(summary.verify, 0);
  const listed = (await call('GET', '/api/items?project=todo&status=open') as Item[]).find((i) => i.id === t.id)!;
  assert.equal(listed.comments.length, 2);
});

test('les quatre filtres de la page Projets : à faire, en cours, à vérifier, à valider ont chacun leur compteur', async () => {
  const project = await call('POST', '/api/projects', { name: 'Filtres' }) as ProjectSummary;
  const summary = async () => (await call('GET', '/api/projects') as ProjectSummary[]).find((p) => p.id === project.id)!;
  const counts = async () => { const s = await summary(); return [s.open, s.doing, s.verify, s.validate]; };
  assert.deepEqual(await counts(), [0, 0, 0, 0]);
  const t = await call('POST', '/api/items', { projectId: project.id, title: 'Une tâche' }) as Item;
  assert.deepEqual(await counts(), [1, 0, 0, 0]);
  await call('PATCH', `/api/items/${t.id}`, { status: 'en_cours' });
  assert.deepEqual(await counts(), [0, 1, 0, 0]);
  await call('PATCH', `/api/items/${t.id}`, { status: 'a_verifier' });
  assert.deepEqual(await counts(), [0, 0, 1, 0]);
  await call('PATCH', `/api/items/${t.id}`, { status: 'a_valider' });
  assert.deepEqual(await counts(), [0, 0, 0, 1], '« à valider » ne compte pas dans « à vérifier »');
  assert.equal((await summary()).check, 1, 'le badge « pour toi » compte toujours les deux');
  await call('PATCH', `/api/items/${t.id}`, { status: 'fait' });
  assert.deepEqual(await counts(), [0, 0, 0, 0]);
});

test('le statut d’une story suit ses tâches : à vérifier > en cours > toutes faites > à faire', async () => {
  const story = await call('POST', '/api/items', { projectId: 'people', title: 'Refonte', kind: 'story' }) as Item;
  const a = await call('POST', '/api/items', { projectId: 'people', title: 'A', parentId: story.id }) as Item;
  const b = await call('POST', '/api/items', { projectId: 'people', title: 'B', parentId: story.id }) as Item;
  const st = async () => ((await call('GET', `/api/items/${story.id}`)) as Item).status;
  assert.equal(await st(), 'a_faire');
  await call('PATCH', `/api/items/${a.id}`, { status: 'en_cours' });
  assert.equal(await st(), 'en_cours');
  await call('POST', `/api/items/${b.id}/comments`, { author: 'Développeur', text: 'Quel nom ?', status: 'a_verifier' });
  assert.equal(await st(), 'a_verifier');
  await call('PATCH', `/api/items/${b.id}`, { status: 'fait' });
  assert.equal(await st(), 'en_cours');
  await call('PATCH', `/api/items/${a.id}`, { status: 'fait' });
  const done = (await call('GET', `/api/items/${story.id}`)) as Item;
  assert.equal(done.status, 'fait'); assert.ok(done.doneAt);
  await call('PATCH', `/api/items/${a.id}`, { status: 'a_valider' });
  assert.equal(await st(), 'a_valider', 'finie mais une tâche à valider');
  await call('PATCH', `/api/items/${a.id}`, { status: 'fait' });
  assert.equal(await st(), 'fait');
  await call('PATCH', `/api/items/${b.id}`, { parentId: null });
  await call('PATCH', `/api/items/${a.id}`, { status: 'a_faire' });
  assert.equal(await st(), 'a_faire', 'rouverte quand une tâche repart');
  await call('DELETE', `/api/items/${a.id}`);
  assert.equal(await st(), 'a_faire', 'sans tâche : elle garde son statut');
});

test('en pause : ni à faire ni à vérifier, « Lancer » la refuse, la story ne la compte pas', async () => {
  const project = await call('POST', '/api/projects', { name: 'Pause', color: '#888888' }) as Project;
  const summary = async () => (await call('GET', '/api/projects') as ProjectSummary[]).find((p) => p.id === project.id)!;
  const story = await call('POST', '/api/items', { projectId: project.id, title: 'Bonap', kind: 'story' }) as Item;
  const a = await call('POST', '/api/items', { projectId: project.id, title: 'Vibe Design', parentId: story.id }) as Item;
  const b = await call('POST', '/api/items', { projectId: project.id, title: 'PWA', parentId: story.id }) as Item;
  const st = async () => ((await call('GET', `/api/items/${story.id}`)) as Item).status;
  const paused = await call('PATCH', `/api/items/${a.id}`, { status: 'en_pause' }) as Item;
  assert.equal(paused.status, 'en_pause');
  let s = await summary();
  assert.deepEqual([s.open, s.doing, s.check, s.verify, s.validate, s.done], [1, 0, 0, 0, 0, 0], 'la tâche en pause ne compte nulle part');
  assert.equal(await st(), 'a_faire', 'la story suit la tâche qui reste');
  await call('PATCH', `/api/items/${b.id}`, { status: 'fait' });
  assert.equal(await st(), 'fait', 'une tâche en pause n’empêche pas la story d’être faite');
  await call('PATCH', `/api/items/${b.id}`, { status: 'en_pause' });
  assert.equal(await st(), 'en_pause', 'toutes en pause : la story aussi');
  s = await summary();
  assert.deepEqual([s.open, s.check], [0, 0]);
  await assert.rejects(call('POST', '/api/launch', { projectId: project.id, itemId: a.id }), /à faire/);
  await call('PATCH', `/api/items/${a.id}`, { status: 'a_faire' });
  assert.equal(await st(), 'a_faire', 'Aymeric la reprend : la story repart');
  assert.equal((await summary()).open, 1);
});

test('une tâche datée en pause reste en pause après la synchro Todo', async () => {
  const t = await call('POST', '/api/items', { projectId: 'people', title: 'Datée en pause', dueDate: '2030-01-02' }) as Item;
  await call('PATCH', `/api/items/${t.id}`, { status: 'en_pause' });
  await pull();
  const after = (await call('GET', `/api/items/${t.id}`)) as Item;
  assert.equal(after.status, 'en_pause');
  assert.ok(after.todoId, 'elle garde sa jumelle dans Todo');
});

test('migration : les tâches « Mise en pause par Aymeric » encore à faire passent en pause, les autres ne bougent pas', async () => {
  const { MIGRATIONS } = await import('../server/db.ts');
  const { DatabaseSync } = await import('node:sqlite');
  const old = new DatabaseSync(':memory:');
  for (const m of MIGRATIONS.slice(0, -1)) old.exec(m);
  old.exec(`INSERT INTO projects (id, name, color, position, created_at) VALUES ('people', 'People', '#000', 1, 'x');
    INSERT INTO items (id, project_id, kind, title, status, position, created_at, updated_at) VALUES
      ('bonap1', 'people', 'tache', 'Vibe Design', 'a_faire', 1, 'x', 'x'),
      ('bonap2', 'people', 'tache', 'PWA', 'a_faire', 2, 'x', 'x'),
      ('autre', 'people', 'tache', 'Autre', 'a_faire', 3, 'x', 'x'),
      ('finie', 'people', 'tache', 'Finie', 'fait', 4, 'x', 'x'),
      ('story', 'people', 'story', 'Bonap', 'a_faire', 5, 'x', 'x');
    INSERT INTO comments (id, item_id, author, text, at) VALUES
      ('c1', 'bonap1', 'Chef de projet', 'Mise en pause par Aymeric le 24/12 : trop structurant', 'x'),
      ('c2', 'bonap2', 'Chef de projet', 'Mise en pause par Aymeric', 'x'),
      ('c3', 'autre', 'Aymeric', 'Pas de Mise en pause par Aymeric ici', 'x'),
      ('c4', 'finie', 'Chef de projet', 'Mise en pause par Aymeric', 'x'),
      ('c5', 'story', 'Chef de projet', 'Mise en pause par Aymeric', 'x');`);
  old.exec(MIGRATIONS.at(-1)!);
  const status = Object.fromEntries((old.prepare('SELECT id, status FROM items').all() as { id: string; status: string }[]).map((r) => [r.id, r.status]));
  assert.deepEqual(status, { bonap1: 'en_pause', bonap2: 'en_pause', autre: 'a_faire', finie: 'fait', story: 'a_faire' });
  old.close();
});

test('un projet en favori passe en tête de la liste, et y reste après une autre modification', async () => {
  const before = await call('GET', '/api/projects') as ProjectSummary[];
  const last = before.filter((p) => !p.archived).at(-1)!;
  assert.equal(last.favorite, false);
  await call('PATCH', `/api/projects/${last.id}`, { favorite: true });
  await call('PATCH', `/api/projects/${last.id}`, { description: 'Toujours en favori' });
  const after = await call('GET', '/api/projects') as ProjectSummary[];
  assert.equal(after[0]!.id, last.id);
  assert.equal(after[0]!.favorite, true);
  await call('PATCH', `/api/projects/${last.id}`, { favorite: false });
  const reset = await call('GET', '/api/projects') as ProjectSummary[];
  assert.notEqual(reset[0]!.id, last.id);
});

test('« Lancer » : le Chef de projet du QG reçoit le projet, une story ou une seule tâche', async () => {
  await call('POST', '/api/projects', { name: 'Lanceur' });
  const story = await call('POST', '/api/items', { projectId: 'lanceur', kind: 'story', title: 'Le bouton' }) as Item;
  const task = await call('POST', '/api/items', { projectId: 'lanceur', parentId: story.id, title: 'Poser le bouton' }) as Item;
  await call('POST', '/api/items', { projectId: 'lanceur', title: 'Déjà faite', status: 'fait' });

  await call('POST', '/api/launch', { projectId: 'lanceur' });
  assert.equal(talks.at(-1)!.mode, 'reply');
  assert.match(talks.at(-1)!.text, /^Dans le projet « Lanceur », dépile toutes les tâches « à faire » de toutes les stories \(1\)\./);
  await call('POST', '/api/launch', { projectId: 'lanceur', itemId: story.id });
  assert.match(talks.at(-1)!.text, /dépile la story « Le bouton » \(1 tâche\)/);
  await call('POST', '/api/launch', { projectId: 'lanceur', itemId: task.id });
  assert.match(talks.at(-1)!.text, /^Dans le projet « Lanceur », story « Le bouton » : fais la tâche « Poser le bouton »\. .*à vérifier/);

  const waiting = await call('POST', '/api/items', { projectId: 'lanceur', title: 'Une question en attente', status: 'a_verifier' }) as Item;
  await assert.rejects(call('POST', '/api/launch', { projectId: 'lanceur', itemId: waiting.id }), /Seule une tâche « à faire »/);
  await call('POST', '/api/launch', { projectId: 'lanceur' });
  assert.match(talks.at(-1)!.text, /\(1\)\./, 'une tâche à vérifier ne compte pas');
  await assert.rejects(call('POST', '/api/launch', { projectId: 'qg-aylabs', itemId: task.id }), /pas dans ce projet/);
  await call('PATCH', `/api/items/${task.id}`, { status: 'fait' });
  await assert.rejects(call('POST', '/api/launch', { projectId: 'lanceur' }), /Aucune tâche/);
  await assert.rejects(call('POST', '/api/launch', { projectId: 'lanceur', itemId: task.id }), /déjà faite/);
  const other = await call('POST', '/api/items', { projectId: 'lanceur', title: 'Celle que le QG refuse' }) as Item;
  await assert.rejects(call('POST', '/api/launch', { projectId: 'lanceur', itemId: other.id }), /QG n’a pas pris la demande : Le moteur du Mac/);
  assert.equal(talks.length, 4);
});

test('l’icône d’un projet : l’icon.svg de son appli, une image glissée la remplace, la retirer rend l’icon.svg', async () => {
  const { iconSvgUrl } = await import('../server/icons.ts');
  assert.equal(iconSvgUrl('https://news.lefeyer.fr'), 'https://news.lefeyer.fr/icon.svg');
  assert.equal(iconSvgUrl('https://x.fr/app?a=1#b'), 'https://x.fr/app/icon.svg');
  assert.equal(iconSvgUrl('ftp://x.fr'), null);

  const icon = async (id: string) => await call('GET', `/api/projects/${id}/icon`) as { type: string; data: Uint8Array };
  await call('POST', '/api/projects', { name: 'Iconique', url: `${process.env.TODO_URL}/site/` });
  const site = await icon('iconique');
  assert.equal(site.type, 'image/svg+xml', 'l’icon.svg de l’appli, pas son favicon');
  assert.equal(Buffer.from(site.data).toString(), SITE_SVG);
  assert.equal((await call('GET', '/api/projects/iconique') as { project: Project }).project.iconAt, null);

  await assert.rejects(call('PUT', '/api/projects/iconique/icon', { image: 'data:image/gif;base64,R0lGODlh' }), /PNG, JPG ou SVG/);
  await assert.rejects(call('PUT', '/api/projects/iconique/icon', { image: `data:image/png;base64,${Buffer.from(SITE_SVG).toString('base64')}` }), /pas l’image annoncée/);
  await assert.rejects(call('PUT', '/api/projects/iconique/icon', { image: `data:image/png;base64,${Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]).toString('base64')}` }), /1 Mo/);
  const withImage = await call('PUT', '/api/projects/iconique/icon', { image: `data:image/png;base64,${PNG.toString('base64')}` }) as Project;
  assert.ok(withImage.iconAt);
  assert.equal((await icon('iconique')).type, 'image/png');
  assert.ok((await call('GET', '/api/projects') as ProjectSummary[]).find((p) => p.id === 'iconique')!.iconAt, 'la liste sait qu’une image a été glissée');

  assert.equal((await call('DELETE', '/api/projects/iconique/icon') as Project).iconAt, null);
  assert.equal((await icon('iconique')).type, 'image/svg+xml', 'retour à l’icône du site');

  await call('POST', '/api/projects', { name: 'Sans icone', url: `${process.env.TODO_URL}/spa/` });
  await assert.rejects(icon('sans-icone'), /Introuvable/, 'pas d’icon.svg (la page d’accueil à la place) : icône neutre, pas de favicon');

  await call('POST', '/api/projects', { name: 'Sans site' });
  await assert.rejects(icon('sans-site'), /Introuvable/, 'ni site ni image : l’interface montre l’icône neutre');
});
