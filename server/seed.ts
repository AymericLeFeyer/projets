// Les projets d'Aymeric au premier démarrage (un par dossier de ~/Git, hors projets tiers).
import type { Project } from '../shared/types.ts';

type Seed = Omit<Project, 'archived' | 'favorite' | 'position' | 'createdAt' | 'iconAt'>;
const p = (id: string, name: string, color: string, description: string, repo: string | null, url: string | null, folder = id): Seed =>
  ({ id, name, color, description, repo: repo && `AymericLeFeyer/${repo}`, url, folder: `~/Git/${folder}` });

export const SEED: Seed[] = [
  p('qg-aylabs', 'QG AyLabs', '#5fd4ff', 'L’équipe d’agents IA : le labo, le Standardiste, Telegram, le moteur du Mac.', 'qg-aylabs', 'https://qg.lefeyer.fr'),
  p('projets', 'Projets', '#7bd88f', 'Ce gestionnaire de projets : projets, stories, tâches, liaison avec Todo.', 'projets', 'https://projects.lefeyer.fr'),
  p('todo', 'Todo', '#38bdf8', 'Les tâches du quotidien, et celles de la chaîne AyLabs.', 'todo', 'https://todo.lefeyer.fr'),
  p('aylabs-creator-studio', 'Creator Studio', '#f0782f', 'Stats de créateur, productions, scripts, produits, sponsors.', 'aylabs-creator-studio', 'https://aylabs-creator-studio.lefeyer.fr'),
  p('vibe-design', 'Vibe Design', '#0ea5e9', 'Le design system commun des applis vibe codées.', 'vibe-design', null),
  p('move', 'Health', '#34d399', 'Bague Ultrahuman, sorties, sommeil, alimentation, poids.', 'health', 'https://health.lefeyer.fr'),
  p('screen-time', 'Screen Time', '#a78bfa', 'Temps d’écran du Mac, de l’iPhone, de la PS5 et de Plex.', 'screen-time', 'https://screentime.lefeyer.fr'),
  p('people', 'People', '#f472b6', 'Carnet de contacts : visites, anniversaires, cadeaux.', 'people', null),
  p('fineprint', 'Fine Print', '#e9c46a', 'Les contrats de marque : lecture par un agent, négociation, TL;DR.', 'fineprint', 'https://fineprint.lefeyer.fr'),
  p('aylabs-tierlists', 'Tier lists', '#ffd166', 'Tier lists annuelles des produits testés AyLabs.', 'aylabs-tierlists', 'https://aylabs.tierlist.lefeyer.fr'),
  p('aylabs', 'Site AyLabs', '#fb7185', 'Le site aylabs.fr et son Content Studio.', 'aylabs', 'https://aylabs.fr'),
  p('linktree', 'Linktree', '#c084fc', 'La page de liens d’aylabs.fr et son admin.', 'linktree', null),
  p('aynalytics', 'Aynalytics', '#22d3ee', 'L’analytics des sites, chez soi.', 'aynalytics', null),
  p('aybot-discord', 'AyBot', '#818cf8', 'Les nouvelles vidéos YouTube relayées sur Discord.', 'aybot-discord', null),
  p('ai-image', 'Image Studio', '#f97316', 'Génération d’images par IA.', 'ai-image', null),
  p('ayko', 'Ayko', '#5eead4', 'L’assistant vocal local de la maison.', 'ayko', null),
  p('nfc-manager', 'NFC Manager', '#facc15', 'Tags NFC qui déclenchent des actions.', 'nfc-manager', null),
  p('awtrix-manager', 'Awtrix Manager', '#fb923c', 'Les afficheurs AWTRIX : providers, widgets, afficheurs.', 'awtrix-manager', null),
  p('glance-admin', 'Glance Admin', '#94a3b8', 'La config du tableau de bord Glance sans SSH.', 'glance-admin', null),
  p('bonap', 'Bonap', '#f48fb1', 'Le front de Mealie : recettes et planning des repas.', 'bonap', null),
  p('wishlist', 'Cadeaux', '#e879f9', 'Les listes de cadeaux à partager et leur console.', 'wishlist', null),
  p('dofus-farm', 'Dofus Kamas', '#a3e635', 'Kamas sur Dofus : farm par zone, brisage, craft.', 'dofus-kamas', null),
  p('interrail-better-planner', 'Interrail', '#60a5fa', 'Planificateur de voyage Interrail : trains, pass, budget.', 'interrail-better-planner', null),
  p('aylabs-remotion', 'Montage Remotion', '#f87171', 'Les animations des vidéos en Remotion.', 'aylabs-remotion', null),
  p('aylabs-services', 'Services AyLabs', '#9ca3af', 'Les services annexes d’AyLabs.', 'aylabs-services', null),
  p('mac-admin', 'Mac admin', '#cbd5e1', 'Le Dockhand des services natifs du Mac mini (Whisper, Ollama…).', null, null),
];
