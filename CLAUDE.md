# CLAUDE.md — Projets

Gestionnaire de projets simple (pas une usine à gaz) : projets → stories → tâches. Node 24 TypeScript (type stripping), `node:http`, `node:sqlite`, zod ; interface React 19 + Vite + Tailwind 4 + Vibe Design (même base que `~/Git/qg-aylabs`).

## Modèle (`shared/types.ts`)
- `Project` : id = slug, nom, description, couleur, dossier (`~/Git/…`), dépôt, url, archivé, favori (en tête de liste). Préremplis par `server/seed.ts` au premier démarrage seulement.
- `Item` : `kind` `tache` | `story`, `parentId` (story du même projet), titre, description, `status` `a_faire` | `en_cours` | `a_verifier` | `a_valider` | `fait` | `en_pause`, `dueDate`, `todoId`.
- `en_pause` : mise de côté par Aymeric, jamais lancée (ni « Lancer », ni le dépilage du QG) ; hors des compteurs « à faire » / « à vérifier » et de la page À faire ; ignorée par le statut de sa story (toutes en pause → story en pause). Aymeric la lève en la repassant « à faire ».

## Liaison Todo (`server/todo.ts`) — règle centrale
- Sans date : la tâche reste ici. Avec une date : elle existe aussi dans Todo (`externalId` `projets:<id>`, tag = nom du projet, `link` vers `/p/<projet>?t=<id>`). Les stories ne vont jamais dans Todo.
- Modif ici → `push` (création / PATCH ; date retirée → la jumelle est supprimée de Todo, sauf si déjà cochée).
- Todo → ici : `pull` toutes les 60 s et à l'ouverture des pages (au plus toutes les 10 s) : cochée/rouverte, date, titre, notes ; supprimée dans Todo → revient ici sans date. Todo injoignable : on enregistre quand même, ça repart à la synchro suivante.
- Todo a été étendu pour ça : champ `link`, filtre `?external=<préfixe>` (`~/Git/todo`, migration 003).

## API
`GET/POST /api/projects`, `GET/PATCH /api/projects/:id`, `GET /api/items?project=&status=open|done|all&kind=`, `GET/PATCH/DELETE /api/items/:id`, `POST /api/items`, `GET/POST /api/sync`, `POST /api/launch {projectId, itemId?}`, `GET/PUT/DELETE /api/projects/:id/icon`. Pas d'auth : Pangolin (projects.lefeyer.fr) ou réseau local.

## Icônes des projets (`server/icons.ts`, `web/src/components/ProjectIcon.tsx`)
Chaque projet montre l'icône de son appli : le serveur va chercher `<url>/icon.svg` (ex. https://news.lefeyer.fr/icon.svg ; pas le favicon, Aymeric n'en veut pas), n'accepte qu'un vrai SVG (une page HTML renvoyée à la place ne compte pas) et la garde en base (`site_icons`, relue chaque semaine, 1 h après un échec). Une image glissée sur la carte ou l'icône de la page projet (PNG/JPG/SVG, 1 Mo, recadrée en carré dans le navigateur) la remplace (`project_icons`) ; « Retirer l'image » rend celle du site. Ni site ni image : 404, l'interface montre une icône neutre à la couleur du projet.

## « Lancer » (`server/qg.ts`)
Bouton sur un projet (toutes ses tâches à faire), une story ou une tâche : `POST /api/launch` → `POST <QG_URL>/api/agents/chef-projet/talk` (mode `reply`, IP locale `http://192.168.68.87:3280`, sans en-tête Origin). Le Chef de projet répond puis passe la main au Développeur ; on n'attend que 8 s (refus immédiat = erreur affichée), la suite se lit dans le QG.

## Déploiement
Commit sur main puis `~/.claude/bin/ship ~/Git/projets` (pipeline Release → stack Dockhand `projets`, port 3290). Tests : `npm test` (faux Todo), `npm run typecheck`.
