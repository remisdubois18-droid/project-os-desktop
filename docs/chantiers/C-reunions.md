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

Aucune ne bloque le chantier : chaque besoin est contourné dans le module. Par ordre d'utilité :

1. **Méthode fournie `builtin.simple` (nouvelle version)** — ajouter le bloc `modules.meetings` si l'on veut autre
   chose que la configuration par défaut, et **retirer la vue liste « Réunions »** : elle porte le même libellé que
   l'onglet du module (deux onglets « Réunions » côte à côte ; le test e2e cible le second avec `.last()`). Format du
   bloc : `src/core/meetings/config.ts` (`MeetingsConfigSchema`), exemple :
   `{ "meetingTypes": [{ "key": "copil", "label": "Comité de pilotage", "sections": [{ "key": "releve", "kind": "validated", "title": "Relevé de décisions" }], "agenda": ["Météo du projet"] }] }`.
   Natures de section : `participants`, `agenda`, `facts`, `validated`, `pending`, `rejected`, `uncertain`, `free`.
   Validation disponible pour le Studio (chantier B) : `meetings.validateConfig { block }`.
2. **Historique lisible des événements de module** (`features/projects/history-text.ts` et `ItemEditor.describeEvent`) :
   les événements du module ont `entityKind: 'meeting'`, `entityId` = identifiant de la réunion, `action: 'meetings.*'`
   et un résumé en français dans `data.summary`. Aujourd'hui l'historique affiche le code brut
   (`meetings.agenda_added`). Proposition : afficher `data.summary` quand il est présent (changement additif, utile à
   tous les modules).
3. **Provenance dans la fiche d'un objet** (`ItemEditor`) : « Issue d'une proposition (meeting) » affiche le code
   technique de la source. Proposition : si `origin.sourceId` désigne un objet du projet, afficher sa référence et son
   titre (ex. « issue de la réunion R-1 « Comité de suivi » ») avec un bouton d'ouverture.
4. **Noyau, `proposals.reject`** : contrairement à `accept` (qui passe par `items.create`), il ne vérifie pas que le
   projet est modifiable (`assertWritable`). Le module le vérifie de son côté ; à corriger dans le noyau pour les autres
   sources (import, IA).
5. **Cycle de vie d'une réunion** : le module s'appuie sur les catégories d'état (`done` = tenue → ordre du jour figé ;
   `cancelled` = annulée → contenu figé). Une réunion ne passe à « Tenue » que par le workflow du noyau (bouton
   « Fiche et statut »). Si la coordination souhaite un bouton « Marquer comme tenue » dans l'onglet, il faudrait un
   rôle ou un indicateur d'état « tenue » dans le contrat de méthode — non demandé pour l'instant.

## Journal

- 2026-09-26 — fiche créée par la coordination.
- 2026-09-26 — Base vérifiée : `npm ci` puis `npm run verify` vert (39 tests, 3 e2e). Note d'environnement : le binaire
  Electron n'avait pas été téléchargé par `npm ci` derrière le proxy Cloud ; résolu par
  `NODE_USE_ENV_PROXY=1 node node_modules/electron/install.js` (aucun fichier du dépôt modifié).
- 2026-09-26 — Contrat `meetings.*`, logique pure (`src/core/meetings/`), module backend (migration
  `meetings.0001_init`, service). Vérifié : `npx vitest run` (14 unitaires + 13 intégration du module, 66 au total). Poussé.
- 2026-09-26 — Interface (onglet « Réunions ») et parcours e2e `meetings.spec.ts`. Libellés neutres vis-à-vis des types
  configurés (« [Action] », « Proposition · Décision », « validation : … »). Vérifié : `npm run verify` vert (66 tests,
  4 e2e). Poussé.
- 2026-09-26 — Fusion de `origin/claude/cool-curie-c6snmd` (f55f5c4 : cockpit UC-15, règles UC-11, `builtin.simple`
  1.2.0) sans conflit. Vérifié sur l'assemblage de la branche : `npm run verify` vert (87 tests, 6 e2e dont
  `meetings.spec.ts`), `npm run licenses` vert (aucune dépendance ajoutée). Poussé. Reste : intégration par la
  coordination.

## Compte rendu final

### Statut honnête

| UC | Couverture | Statut |
|---|---|---|
| UC-29 Préparer | Planification (création de l'objet réunion), ordre du jour ordonné (points libres ou liés à un objet, monter/descendre, renommer, retirer), dossier calculé sur les données réelles (actions en retard, à échéance sous 14 jours, autres actions ouvertes, décisions à instruire, propositions en attente, suites de la réunion précédente, éléments créés depuis), modifiable jusqu'à la tenue | intégré sur la branche du chantier, parcours e2e passé ; **non vérifié sur l'assemblage de coordination** |
| UC-30 Tenir (sans audio) | Participants (présent, excusé, absent, non renseigné), notes par point et générales, point incertain, pièces jointes copiées sous `files/meetings/<réunion>/` (empreinte SHA-256, ouverture par `shell.openPath`) ; mention visible « aucun enregistrement audio ni transcription » | idem ; enregistrement audio **hors périmètre** (A6) |
| UC-32 Compte rendu (manuel) | Brouillon généré par sections selon le type de réunion (défaut : participants, faits et échanges, décisions et actions validées, propositions en attente, points incertains), corrigeable, publication = version figée (déclencheurs SQL), correction = nouvelle version avec motif obligatoire ; types configurables par `modules.meetings` | idem |
| UC-33 Examiner | Accepter, modifier puis accepter, rejeter avec motif obligatoire, pour chaque proposition ; rien n'entre au registre avant | idem |
| UC-34 Source, doublons, contradictions | Extrait source et point d'origine conservés et affichés ; alertes non bloquantes : doublon d'objet ouvert, proposition semblable en attente, décision proche d'une décision déjà prise ; affichées pendant la saisie et à l'examen | idem ; heuristique lexicale (voir limites) |
| UC-35 Intégrer | Objet accepté créé par le noyau (provenance, validateur), lien `produced_by` (et `decided_in` pour une décision) ; même référence dans Actions, Kanban, Planning, Calendrier ; liste des éléments produits par la réunion ; suggestion dans le dossier de la réunion suivante | idem |

« Intégré » au sens de `CONTRACTS.md` §6 (fusionné dans la branche de coordination) reste à faire par la coordination.

### Fichiers créés ou modifiés (tous attribués au chantier)

- `src/core/contracts/api/meetings.ts` — contrat : 24 méthodes `meetings.*`, types de résultat.
- `src/core/meetings/` — `config.ts` (schéma du bloc `modules.meetings`, configuration par défaut), `similarity.ts`
  (similarité, alertes), `preparation.ts` (dossier, réunion précédente), `minutes.ts` (génération du compte rendu),
  `index.ts`.
- `src/backend/modules/meetings/` — `index.ts` (gestionnaires), `migrations.ts` (`meetings.0001_init` : tables
  `meeting_details`, `meeting_agenda`, `meeting_participants`, `meeting_attachments`, `meeting_proposals`,
  `meeting_minutes_drafts`, `meeting_minutes` figée), `service.ts`.
- `src/renderer/features/meetings/` — `index.tsx` (onglet), `MeetingsTab.tsx`, `MeetingView.tsx`,
  `PreparationPanel.tsx`, `SessionPanel.tsx`, `ProposalDialog.tsx`, `ReviewPanel.tsx`, `MinutesPanel.tsx`,
  `AlertList.tsx`, `common.ts`, `meetings.css` (classes `meetings-*`).
- `tests/unit/meetings.test.ts` (14), `tests/integration/meetings.test.ts` (13), `tests/e2e/meetings.spec.ts` (1 parcours).
- `docs/chantiers/C-reunions.md`.

### Commandes exécutées et résultats (branche `claude/chantier-c-reunions`, après fusion de f55f5c4)

- `npm run verify` → types OK, frontières conformes, **87 tests** unitaires/intégration OK, **6 parcours e2e** OK
  (dont `meetings.spec.ts` ≈ 11 s, avec fermeture et relance réelles d'Electron sous xvfb).
- `npm run licenses` → OK ; aucune dépendance nouvelle.
- Captures du parcours : `test-results/screens/c01-preparation.png` … `c06-reunion-suivante.png` (non versionnées).

### Décisions de conception prises dans le module (réversibles)

- Réunion précédente = dernière réunion non annulée de date antérieure (ou même date, créée avant).
- « Proche de l'échéance » = dans les 14 jours après la date de la réunion (`DUE_SOON_DAYS`).
- Ordre du jour figé quand la réunion est dans un état de catégorie `done` ; tout le contenu figé si `cancelled`.
- Seuls les types de trait `action` ou `decision` peuvent être proposés depuis une réunion.
- Une réunion créée hors du module (bouton « + Réunion ») fonctionne : ses compléments sont créés à la première écriture.
- Pièce jointe : 100 Mo au plus ; copie atomique (fichier temporaire puis renommage), rien n'est enregistré si la copie
  échoue ; le retrait supprime le fichier de l'espace (la trace reste dans l'historique avec l'empreinte).

### Limites

- Similarité lexicale (mots normalisés, coefficient de Dice) : ne détecte pas les synonymes (« Choisir » / « Choix »),
  seuil fixe 0,6. Les alertes n'étant jamais bloquantes, l'humain arbitre ; pas d'IA par principe.
- Contradiction = décision proposée proche d'une décision de catégorie `done` ; pas d'analyse du sens.
- Pas de contrôle de révision sur les points, participants et notes (poste unique, verrou d'espace) ; le brouillon de
  compte rendu en a un (`rev`).
- Pas d'export du compte rendu (document Word/PDF) : relève des modèles documentaires (vague 4, UC-23 à 25).
- Historique : les événements du module s'affichent avec leur code technique tant que la demande n° 2 n'est pas traitée.
- Vérifié sous Linux uniquement (sources construites) ; non exécuté sur l'application empaquetée ni sur Windows.

### Questions ouvertes

- A6 (confidentialité, conservation) : conditionne tout enregistrement audio ou transcription (UC-31). Rien n'est
  enregistré aujourd'hui.
- Faut-il des types de réunion par défaut plus riches dans la méthode fournie (copil, point d'équipe…) ? Choix
  laissé à la coordination et à l'utilisateur, sans règle Exempleville.
- Publication du compte rendu : faut-il la réserver à un rôle (UC-36, A5) ? Aujourd'hui, tout utilisateur de l'espace.
