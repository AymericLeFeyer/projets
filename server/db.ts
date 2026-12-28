// La base SQLite : projets et éléments (tâches et stories). Migrations à la suite, jamais modifiées une fois publiées.
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { DB_FILE } from './config.ts';
import { SEED } from './seed.ts';
import type { Comment, Item, Kind, Project, ProjectSummary, Status } from '../shared/types.ts';

export const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

export const MIGRATIONS = [
  `CREATE TABLE projects (
     id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', color TEXT NOT NULL,
     folder TEXT, repo TEXT, url TEXT, archived INTEGER NOT NULL DEFAULT 0, position REAL NOT NULL, created_at TEXT NOT NULL
   );
   CREATE TABLE items (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     parent_id TEXT REFERENCES items(id) ON DELETE SET NULL, kind TEXT NOT NULL, title TEXT NOT NULL,
     description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, due_date TEXT, todo_id TEXT,
     position REAL NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, done_at TEXT
   );
   CREATE INDEX idx_items_project ON items (project_id, status);`,
  `CREATE TABLE comments (
     id TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
     author TEXT NOT NULL, text TEXT NOT NULL, at TEXT NOT NULL
   );
   CREATE INDEX idx_comments_item ON comments (item_id, at);`,
  `ALTER TABLE projects ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0;`,
  // l'image glissée sur un projet (elle remplace l'icône du site) ; l'icône de chaque site, gardée en cache
  `CREATE TABLE project_icons (
     project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE, type TEXT NOT NULL, data BLOB NOT NULL, at TEXT NOT NULL
   );
   CREATE TABLE site_icons (url TEXT PRIMARY KEY, type TEXT, data BLOB, fetched_at TEXT NOT NULL);`,
  // l'icône d'un site devient son /icon.svg (plus le favicon) : on oublie les favicons gardés
  `DELETE FROM site_icons;`,
  // le statut « en pause » : les tâches mises en pause à la main (le 24/12, Bonap) le prennent
  `UPDATE items SET status = 'en_pause' WHERE kind = 'tache' AND status = 'a_faire'
     AND EXISTS (SELECT 1 FROM comments c WHERE c.item_id = items.id AND c.text LIKE 'Mise en pause par Aymeric%');`,
];
const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
for (let v = version; v < MIGRATIONS.length; v++) {
  db.exec('BEGIN');
  try { db.exec(MIGRATIONS[v]!); db.exec(`PRAGMA user_version = ${v + 1}`); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
}

// ── projets ──
interface ProjectRow { id: string; name: string; description: string; color: string; folder: string | null; repo: string | null; url: string | null; archived: number; favorite: number; position: number; created_at: string; icon_at: string | null }
const toProject = (r: ProjectRow): Project => ({
  id: r.id, name: r.name, description: r.description, color: r.color, folder: r.folder, repo: r.repo, url: r.url,
  archived: !!r.archived, favorite: !!r.favorite, position: r.position, createdAt: r.created_at, iconAt: r.icon_at ?? null,
});

const ICON_AT = '(SELECT at FROM project_icons pi WHERE pi.project_id = p.id) AS icon_at';

export function listProjects(): ProjectSummary[] {
  const rows = db.prepare(`SELECT p.*, ${ICON_AT},
      (SELECT COUNT(*) FROM items i WHERE i.project_id = p.id AND i.kind = 'tache' AND i.status = 'a_faire') AS open,
      (SELECT COUNT(*) FROM items i WHERE i.project_id = p.id AND i.kind = 'tache' AND i.status = 'en_cours') AS doing,
      (SELECT COUNT(*) FROM items i WHERE i.project_id = p.id AND i.status IN ('a_verifier', 'a_valider')) AS "check",
      (SELECT COUNT(*) FROM items i WHERE i.project_id = p.id AND i.status = 'a_verifier') AS verify,
      (SELECT COUNT(*) FROM items i WHERE i.project_id = p.id AND i.status = 'a_valider') AS validate,
      (SELECT COUNT(*) FROM items i WHERE i.project_id = p.id AND i.kind = 'tache' AND i.status = 'fait') AS done,
      (SELECT COUNT(*) FROM items i WHERE i.project_id = p.id AND i.kind = 'story' AND i.status != 'fait') AS stories
    FROM projects p ORDER BY p.archived, p.favorite DESC, p.position, p.name`).all() as unknown as (ProjectRow & { open: number; doing: number; check: number; verify: number; validate: number; done: number; stories: number })[];
  return rows.map((r) => ({ ...toProject(r), open: r.open, doing: r.doing, check: r.check, verify: r.verify, validate: r.validate, done: r.done, stories: r.stories }));
}
export function getProject(id: string): Project | null {
  const r = db.prepare(`SELECT p.*, ${ICON_AT} FROM projects p WHERE p.id = ?`).get(id) as ProjectRow | undefined;
  return r ? toProject(r) : null;
}
export function saveProject(p: Omit<Project, 'iconAt'>): Project {
  db.prepare(`INSERT INTO projects (id, name, description, color, folder, repo, url, archived, favorite, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, color = excluded.color, folder = excluded.folder,
      repo = excluded.repo, url = excluded.url, archived = excluded.archived, favorite = excluded.favorite, position = excluded.position`)
    .run(p.id, p.name, p.description, p.color, p.folder, p.repo, p.url, p.archived ? 1 : 0, p.favorite ? 1 : 0, p.position, p.createdAt);
  return getProject(p.id)!;
}
// ── icônes : l'image glissée sur un projet, et le cache des icônes de sites ──
export interface Icon { type: string; data: Uint8Array }
export function getProjectIcon(projectId: string): Icon | null {
  const r = db.prepare('SELECT type, data FROM project_icons WHERE project_id = ?').get(projectId) as { type: string; data: Uint8Array } | undefined;
  return r ? { type: r.type, data: r.data } : null;
}
export function setProjectIcon(projectId: string, icon: Icon): void {
  db.prepare(`INSERT INTO project_icons (project_id, type, data, at) VALUES (?, ?, ?, ?)
    ON CONFLICT(project_id) DO UPDATE SET type = excluded.type, data = excluded.data, at = excluded.at`).run(projectId, icon.type, icon.data, new Date().toISOString());
}
export const removeProjectIcon = (projectId: string): void => { db.prepare('DELETE FROM project_icons WHERE project_id = ?').run(projectId); };

export interface CachedSiteIcon { icon: Icon | null; fetchedAt: string }
export function getSiteIcon(url: string): CachedSiteIcon | null {
  const r = db.prepare('SELECT type, data, fetched_at FROM site_icons WHERE url = ?').get(url) as { type: string | null; data: Uint8Array | null; fetched_at: string } | undefined;
  if (!r) return null;
  return { icon: r.type && r.data ? { type: r.type, data: r.data } : null, fetchedAt: r.fetched_at };
}
export function setSiteIcon(url: string, icon: Icon | null): void {
  db.prepare(`INSERT INTO site_icons (url, type, data, fetched_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(url) DO UPDATE SET type = excluded.type, data = excluded.data, fetched_at = excluded.fetched_at`)
    .run(url, icon?.type ?? null, icon?.data ?? null, new Date().toISOString());
}

export const nextProjectPosition = (): number =>
  ((db.prepare('SELECT MAX(position) AS m FROM projects').get() as { m: number | null }).m ?? 0) + 1024;

// ── éléments ──
interface ItemRow { id: string; project_id: string; parent_id: string | null; kind: string; title: string; description: string; status: string; due_date: string | null; todo_id: string | null; position: number; created_at: string; updated_at: string; done_at: string | null }
const toItem = (r: ItemRow, comments: Comment[] = []): Item => ({
  comments, id: r.id, projectId: r.project_id, parentId: r.parent_id, kind: r.kind as Kind, title: r.title, description: r.description,
  status: r.status as Status, dueDate: r.due_date, todoId: r.todo_id, position: r.position, createdAt: r.created_at, updatedAt: r.updated_at, doneAt: r.done_at,
});

export interface ItemFilter { project?: string; status?: 'open' | 'done' | 'all'; kind?: Kind; dated?: boolean }
export function listItems(f: ItemFilter = {}): Item[] {
  const where: string[] = []; const params: (string | number)[] = [];
  if (f.project) { where.push('project_id = ?'); params.push(f.project); }
  if (f.status === 'open') where.push("status != 'fait'");
  if (f.status === 'done') where.push("status = 'fait'");
  if (f.kind) { where.push('kind = ?'); params.push(f.kind); }
  if (f.dated) where.push('due_date IS NOT NULL');
  const rows = db.prepare(`SELECT * FROM items ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY kind = 'tache', position, created_at`).all(...params) as unknown as ItemRow[];
  const byItem = commentsFor(rows.map((r) => r.id));
  return rows.map((r) => toItem(r, byItem.get(r.id)));
}

// ── questions et réponses ──
interface CommentRow { id: string; item_id: string; author: string; text: string; at: string }
function commentsFor(ids: string[]): Map<string, Comment[]> {
  const out = new Map<string, Comment[]>();
  if (!ids.length) return out;
  const rows = db.prepare(`SELECT * FROM comments WHERE item_id IN (${ids.map(() => '?').join(',')}) ORDER BY at`).all(...ids) as unknown as CommentRow[];
  for (const r of rows) {
    const list = out.get(r.item_id) ?? [];
    list.push({ id: r.id, itemId: r.item_id, author: r.author, text: r.text, at: r.at });
    out.set(r.item_id, list);
  }
  return out;
}
export function addComment(itemId: string, author: string, text: string): Comment {
  const c: Comment = { id: crypto.randomUUID(), itemId, author, text, at: new Date().toISOString() };
  db.prepare('INSERT INTO comments (id, item_id, author, text, at) VALUES (?, ?, ?, ?, ?)').run(c.id, c.itemId, c.author, c.text, c.at);
  return c;
}
export function getItem(id: string): Item | null {
  const r = db.prepare('SELECT * FROM items WHERE id = ?').get(id) as ItemRow | undefined;
  return r ? toItem(r, commentsFor([r.id]).get(r.id)) : null;
}
export function saveItem(i: Item): Item {
  const before = i.kind === 'tache' ? getRow(i.id)?.parent_id ?? null : null;
  db.prepare(`INSERT INTO items (id, project_id, parent_id, kind, title, description, status, due_date, todo_id, position, created_at, updated_at, done_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET project_id = excluded.project_id, parent_id = excluded.parent_id, kind = excluded.kind, title = excluded.title,
      description = excluded.description, status = excluded.status, due_date = excluded.due_date, todo_id = excluded.todo_id,
      position = excluded.position, updated_at = excluded.updated_at, done_at = excluded.done_at`)
    .run(i.id, i.projectId, i.parentId, i.kind, i.title, i.description, i.status, i.dueDate, i.todoId, i.position, i.createdAt, i.updatedAt, i.doneAt);
  if (i.kind === 'tache') for (const s of new Set([before, i.parentId])) if (s) followTasks(s);
  return getItem(i.id)!;
}
export function deleteItem(id: string): void {
  const parent = getRow(id)?.parent_id ?? null;
  db.prepare('DELETE FROM items WHERE id = ?').run(id);
  if (parent) followTasks(parent);
}
const getRow = (id: string) => db.prepare('SELECT * FROM items WHERE id = ?').get(id) as ItemRow | undefined;

/**
 * Le statut d'une story suit ses tâches : une à vérifier → à vérifier (c'est ce qui attend Aymeric) ; sinon une en cours →
 * en cours ; toutes finies → à valider s'il en reste une à valider, faite sinon ; sinon à faire. Une story sans tâche garde
 * le statut qu'on lui donne. Les tâches en pause ne comptent pas ; toutes en pause → la story est en pause.
 */
export function storyStatus(all: Status[]): Status | null {
  if (!all.length) return null;
  const tasks = all.filter((s) => s !== 'en_pause');
  if (!tasks.length) return 'en_pause';
  if (tasks.includes('a_verifier')) return 'a_verifier';
  if (tasks.includes('en_cours')) return 'en_cours';
  if (tasks.every((s) => s === 'fait' || s === 'a_valider')) return tasks.includes('a_valider') ? 'a_valider' : 'fait';
  return 'a_faire';
}
function followTasks(storyId: string): void {
  const story = getRow(storyId);
  if (!story || story.kind !== 'story') return;
  const tasks = (db.prepare("SELECT status FROM items WHERE parent_id = ? AND kind = 'tache'").all(storyId) as { status: Status }[]).map((r) => r.status);
  const next = storyStatus(tasks);
  if (!next || next === story.status) return;
  const now = new Date().toISOString();
  db.prepare('UPDATE items SET status = ?, done_at = ?, updated_at = ? WHERE id = ?').run(next, next === 'fait' ? (story.done_at ?? now) : null, now, storyId);
}
/** Au démarrage : les stories existantes s'alignent sur leurs tâches. */
export function followAllStories(): void {
  for (const r of db.prepare("SELECT id FROM items WHERE kind = 'story'").all() as { id: string }[]) followTasks(r.id);
}
export const nextItemPosition = (projectId: string): number =>
  ((db.prepare('SELECT MAX(position) AS m FROM items WHERE project_id = ?').get(projectId) as { m: number | null }).m ?? 0) + 1024;

export const newId = (): string => crypto.randomUUID();

followAllStories();

// premier démarrage : tous les projets d'Aymeric
if (!(db.prepare('SELECT COUNT(*) AS n FROM projects').get() as { n: number }).n) {
  const now = new Date().toISOString();
  SEED.forEach((p, i) => saveProject({ ...p, archived: false, favorite: false, position: (i + 1) * 1024, createdAt: now }));
}
