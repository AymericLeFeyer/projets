<div align="center">

<img src="web/public/icon.svg" alt="" width="72" />

# Projets

**Les idées à dépiler, rangées par projet.**<br/>
Chaque appli a son projet, ses stories et ses tâches. Une tâche sans date attend ici ; dès qu’on lui donne une date, elle part dans [Todo](https://github.com/AymericLeFeyer/todo), et ce qui s’y passe revient ici.

[![Image Docker](https://github.com/aymericlefeyer/projets/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/aymericlefeyer/projets/actions/workflows/release.yml)
![Node ≥ 24](https://img.shields.io/badge/node-%E2%89%A5%2024-417e38?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-2b4593?logo=typescript&logoColor=white)
[![Vibe Design](https://img.shields.io/badge/Vibe%20Design-1.9.0-0ea5e9)](https://github.com/AymericLeFeyer/vibe-design)

</div>

## Ce que ça fait

- **Projets** : un par appli (dossier, dépôt, adresse en ligne), préremplis au premier démarrage.
- **Tâches** : un titre, une description, un statut (à faire, en cours, fait), une date facultative.
- **Stories** : les gros morceaux, qui regroupent des tâches. Elles restent ici, jamais dans Todo.
- **Todo** : une tâche datée y est créée (tag du projet, lien « Ouvrir la fiche d’origine ») ; cochée, décalée ou renommée dans Todo, elle l’est ici aussi. Retirer la date la retire de Todo.
- **Agents** : le QG AyLabs lit et écrit par l’API (`GET /api/items?project=…&status=open`, `POST /api/items`, `PATCH /api/items/:id`) pour noter une idée ou dépiler les tâches d’un projet.

## Lancer

```bash
npm install
npm run dev        # API sur :3290 (PORT)
API_PORT=3290 npm run dev:web
npm test
```

Variables : `PUBLIC_URL`, `TODO_URL` (Todo vu du serveur), `TODO_API_KEY`, `DATA_DIR`. Image publiée sur GHCR par la CI, déployée par la stack Dockhand `projets` (port 3290).
