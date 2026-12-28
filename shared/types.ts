// Le modèle, partagé entre le serveur et l'interface.

/** Où en est une tâche ou une story. */
export const STATUSES = ['a_faire', 'en_cours', 'a_verifier', 'a_valider', 'fait', 'en_pause'] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<Status, string> = { a_faire: 'À faire', en_cours: 'En cours', a_verifier: 'À vérifier', a_valider: 'À valider', fait: 'Fait', en_pause: 'En pause' };
/** Ce que veut dire chaque colonne. */
export const STATUS_HINT: Record<Status, string> = {
  a_faire: 'Prêt à être pris',
  en_cours: 'Quelqu’un est dessus',
  a_verifier: 'Pas fini : des questions pour Aymeric, ou à vérifier',
  a_valider: 'Fini par un agent : Aymeric regarde, puis confirme',
  fait: 'Terminé',
  en_pause: 'Attend qu’Aymeric la reprenne : jamais lancée',
};

/** Un message sur une tâche : une question d'un agent, la réponse d'Aymeric. */
export interface Comment {
  id: string;
  itemId: string;
  /** « Aymeric » ou le nom de l'agent */
  author: string;
  text: string;
  at: string;
}

/** Une tâche (ce qu'on dépile) ou une story (un gros morceau qui regroupe des tâches, jamais envoyé dans Todo). */
export type Kind = 'tache' | 'story';

export interface Project {
  /** slug : « qg-aylabs », « todo »… */
  id: string;
  name: string;
  description: string;
  /** couleur du projet (pastille, tag dans Todo) */
  color: string;
  /** dossier sur le Mac (~/Git/…), là où un agent travaille */
  folder: string | null;
  /** dépôt GitHub « propriétaire/nom » */
  repo: string | null;
  /** adresse de l'appli en ligne */
  url: string | null;
  archived: boolean;
  /** en favori : en tête de la liste */
  favorite: boolean;
  position: number;
  createdAt: string;
  /** quand une image a été glissée sur le projet (elle remplace l'icône du site) ; null = l'icône du site */
  iconAt: string | null;
}

/** Les images qu'on peut glisser sur un projet, et leur poids maximal. */
export const ICON_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml'] as const;
export const ICON_MAX_BYTES = 1024 * 1024;

/** Un projet avec ses compteurs, pour les listes. */
export interface ProjectSummary extends Project {
  open: number;
  doing: number;
  /** à vérifier ou à valider : ça attend Aymeric */
  check: number;
  /** à vérifier seulement : des questions pour Aymeric */
  verify: number;
  /** à valider seulement : c'est fait, Aymeric regarde avant de passer en fait */
  validate: number;
  done: number;
  stories: number;
}

export interface Item {
  id: string;
  projectId: string;
  /** la story qui la regroupe (tâches seulement) */
  parentId: string | null;
  kind: Kind;
  title: string;
  description: string;
  status: Status;
  /** YYYY-MM-DD ; posée = la tâche vit aussi dans Todo */
  dueDate: string | null;
  /** la tâche jumelle dans Todo */
  todoId: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
  doneAt: string | null;
  /** les questions et réponses, du plus ancien au plus récent */
  comments: Comment[];
}

/** L'état de la liaison avec Todo. */
export interface SyncState {
  ok: boolean;
  at: string | null;
  error: string | null;
}

/** Aujourd'hui, en YYYY-MM-DD (fuseau de la machine, Europe/Paris en prod). */
export function today(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDaysTo(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return today(new Date(y, m - 1, d + n));
}
