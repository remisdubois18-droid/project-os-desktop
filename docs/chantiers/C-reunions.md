# Chantier C — Réunions et décisions (sans IA)

- **Branche** : `claude/chantier-c-reunions` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-29, UC-30 (sans enregistrement audio), UC-32 (compte rendu manuel), UC-33, UC-34, UC-35 ;
  parcours 1 (réunion manuelle) et 3 (sans transcription)
- **Dépend de** (lecture seule) : objets (`items.*`), propositions (`proposals.*` : validation humaine, provenance),
  liens (`links.*`, genre `produced_by`), traits `meeting`/`action`/`decision`, catégories d'état, `shell.*`

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/meetings.ts` (méthodes `meetings.*`)
- `src/core/meetings/**` (logique pure : suggestions d'ordre du jour, détection de doublons, structure du compte
  rendu, schéma du bloc de configuration `modules.meetings`)
- `src/backend/modules/meetings/**` (tables `meeting_*`, fichiers sous `files/meetings/`)
- `src/renderer/features/meetings/**`
- `tests/unit/meetings*.test.ts`, `tests/integration/meetings*.test.ts`, `tests/e2e/meetings.spec.ts`
- `docs/chantiers/C-reunions.md`

Ne pas modifier les méthodes fournies : sans bloc `modules.meetings`, le module applique une configuration par
défaut documentée (un type de réunion générique). Les types de réunion configurables (UC-32) se testent avec une
méthode de test créée par l'API (`methods.createDraft` / `updateDraft` / `publish`). La coordination ajoutera ensuite la
configuration à `builtin.simple` (nouvelle version) et retirera la vue liste « Réunions » en doublon de l'onglet.

## Principes

- Une réunion **est un objet** du type de trait `meeting` (même identifiant dans la liste, le calendrier,
  l'historique). Le module stocke seulement les compléments : ordre du jour, participants, notes, pièces jointes,
  versions du compte rendu.
- Rien n'entre dans les registres officiels sans validation humaine : les actions et décisions issues de la réunion
  sont des **propositions** (`proposals.create`, source = la réunion, extrait = la note) acceptées, modifiées ou
  rejetées explicitement.
- Aucun enregistrement audio ni transcription (question A6 non arbitrée) : l'interface l'indique.

## Résultats attendus

1. **Onglet « Réunions »** d'un projet (si la méthode a un type de trait `meeting`) : réunions à venir et passées ;
   planifier une réunion (création de l'objet réunion).
2. **Préparation** (UC-29) : ordre du jour ordonné (points libres ou liés à des objets) ; **dossier de préparation**
   proposé à partir des données réelles (actions ouvertes, en retard ou proches de l'échéance, décisions à instruire,
   propositions en attente, éléments créés depuis la réunion précédente) ; modifiable jusqu'à la tenue.
3. **Tenue** (UC-30) : participants (présent, excusé, absent), notes par point et générales, marquage « point
   incertain », pièces jointes copiées dans l'espace (ouverture par `shell.openPath`).
4. **Propositions en séance** : depuis une note, proposer une action ou une décision (extrait conservé).
5. **Compte rendu** (UC-32) : brouillon généré par sections selon le type de réunion (par défaut : participants,
   faits et échanges, décisions et actions validées, propositions en attente, points incertains), corrigeable avant
   publication ; publication = version figée ; correction = nouvelle version.
6. **Examen** (UC-33) : accepter, modifier puis accepter, rejeter avec motif, chaque proposition.
7. **Source, doublons, contradictions** (UC-34) : lien vers l'extrait source ; alerte (non bloquante) si une proposition
   ressemble à un objet ouvert ou à une autre proposition ; alerte si une proposition de décision porte sur un sujet
   déjà décidé.
8. **Intégration** (UC-35) : l'objet accepté apparaît sous la même référence dans les vues du projet et dans les
   suggestions de la réunion suivante ; la réunion liste les objets qu'elle a produits.

## Critères de validation

- Unitaires : suggestions d'ordre du jour, similarité/doublons, génération du compte rendu, schéma de configuration.
- Intégration : cycle complet via l'API (préparation, tenue, propositions, compte rendu, publication immuable,
  acceptation/rejet) et persistance après réouverture de l'espace.
- e2e `meetings.spec.ts` : planifier R-1 → l'ordre du jour propose l'action ouverte A-1 → tenue (participants, notes,
  point incertain) → deux propositions (action avec responsable et échéance, décision) → le compte rendu affiche les
  sections attendues → accepter l'action en modifiant l'échéance, rejeter la décision avec motif → A-2 visible dans
  Actions, Kanban, Planning, Calendrier, avec provenance (réunion, validateur) → publier le compte rendu → planifier la
  réunion suivante : A-2 est suggérée → fermer et relancer l'application : tout est conservé.
- `npm run verify` vert.

## Demandes au coordinateur

(vide)

## Journal

- 2026-09-26 — fiche créée par la coordination.
