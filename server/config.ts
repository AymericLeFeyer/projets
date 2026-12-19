// Réglages, par variables d'environnement.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export const PORT = Number(process.env.PORT || 3290);
export const HOST = process.env.HOST || '127.0.0.1';
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(root, 'data'));
export const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'projets.db');
/** Adresse publique : liens « Ouvrir la fiche » posés dans Todo, et origine autorisée pour les écritures. */
export const PUBLIC_URL = (process.env.PUBLIC_URL || 'https://projects.lefeyer.fr').replace(/\/$/, '');
/** Todo, vu depuis le serveur (IP locale entre services du homelab). */
export const TODO_URL = (process.env.TODO_URL || 'http://192.168.68.87:3333').replace(/\/$/, '');
export const TODO_API_KEY = process.env.TODO_API_KEY || '';
/** Le QG, vu depuis le serveur : « Lancer » y envoie une demande au Chef de projet. */
export const QG_URL = (process.env.QG_URL || 'http://192.168.68.87:3280').replace(/\/$/, '');
/** Pas de synchro avec Todo (tests). */
export const NO_SYNC = process.env.NO_SYNC === '1';

if (DB_FILE !== ':memory:') fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
