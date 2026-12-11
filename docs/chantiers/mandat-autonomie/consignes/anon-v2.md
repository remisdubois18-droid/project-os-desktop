# Consigne de la tranche anon-v2 (mandat D-288, export anonymisé sans nom d'intervenant ni de titulaire de rôle, vague 8)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-anon-v2`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/anon-v2.md`.
- Taille : M (deux étapes, un commit chacune au moins : intervenants gardés avec le compte rendu ; noms des rôles du projet).
- Passage au registre : CH-362.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v8-inventaire-reste.md` (A5) et `v8-inventaire-lots2.md` (V8-anon-roles) ; notes
  `livraisons/anon-intervenants.md` (passage P1, relance 2) et `livraisons/j4b.md` (anonymisation de `given_as`). Cette consigne
  prévaut ; les numéros de ligne sont à revérifier.

**Décisions** : D-288 ; D-298 (rôle au moment du visa) ; aucune règle d'anonymisation affaiblie ; CH-12 (la boucle existante des noms
de personnes, jamais une seconde passe).

**Tranches parallèles.** kanban-focus (CH-363), jalons-suites (CH-364), doc-i (CH-365), suites-libelles (CH-366), s21-options (CH-367)
et seance-points (CH-368) avancent en même temps sur des fichiers disjoints. Ne touche pas à `src/backend/modules/core/phases.ts`
(jalons-suites), `src/backend/modules/documents/**` (doc-i, suites-libelles), `src/renderer/features/meetings/**` (seance-points),
`src/core/contracts/api/meetings.ts` (seance-points, si besoin).

## 1. Geste et critère

**Geste.** Claire importe le VTT d'un COPIL (« Paul Durand » parle), génère et publie le compte rendu « texte parlé » ; la règle de
conservation efface ensuite la transcription. Elle fait **Exporter les données (anonymisé)** : « Paul Durand » n'apparaît nulle part
(brouillon, versions publiées, `generated_sections`). Dans le même projet, Marie Martin tient « Responsable du budget » (rôles du projet)
et une absence datée nomme Luc Petit ; un visa garde « par délégation de Marie Martin » (`given_as`) : aucun de ces noms ne sort en clair.

**Lignes couvertes.** Suite P1 d'anon-intervenants ; suite de j4b (`given_as`, `role_assignments`). UC-03, UC-32.

## 2. Fichiers attribués

- `src/backend/modules/meetings/migrations.ts` : une étape **après la dernière en place** (`meetings.0009_…`), ajout seul : colonne
  `speakers` (texte JSON, liste `[{ speaker }]`) de `meeting_minutes_drafts` et de `meeting_minutes`. Une version déjà publiée garde
  `NULL` (déclencheur en ajout seul) : limite écrite.
- `src/backend/modules/meetings/service.ts` : `generateMinutes` (écrit les intervenants distincts des passages employés, **union** avec la
  valeur précédente à la régénération) et `publishMinutes` (recopie) **seulement**. Les intervenants viennent de la même liste de
  passages que `src/core/meetings/spoken.ts` (lecture seule).
- `src/backend/modules/backup/anonymize.ts` : `PERSON_NAME_JSON_COLUMNS` complétée (`meeting_minutes_drafts.speakers`,
  `meeting_minutes.speakers`) ; relevé des noms de personnes rangés dans les JSON des rôles du projet (`projects.role_assignments` :
  titulaires ; absences et délégataires) et dans `doc_review_reviewers.given_as` (`delegations[].holder`), par la même boucle et la même
  garde des libellés (`loggedName`, `speakerLabel`) ; forme exacte à écrire dans la note.
- `tests/integration/sav-anon-inventaire.test.ts` : classement des colonnes neuves ou reclassées (`given_as` passe de `limite` à traité
  si le relevé le couvre) et cas d'essai.
- Essais neufs `tests/integration/mandat-anon-v2*.test.ts` (et e2e `tests/e2e/mandat-anon-v2.spec.ts` si utile).
- `docs/guide/02-espace-sauvegarde.md` : la phrase « Limite : une fois la transcription supprimée… » devient juste ; une phrase sur les
  rôles du projet.
- Note `docs/chantiers/mandat-autonomie/livraisons/anon-v2.md`.

## 3. Lecture seule et passages à demander

**Lecture seule** : `src/core/meetings/**`, `src/backend/modules/recordings/**`, `src/backend/modules/sync/**`, `src/core/access/**`.

**Passages**, avec la valeur exacte : empreinte de `meetings.0009` (`tests/unit/migrations-frozen.test.ts`) ; classement des tables
(`tests/unit/f1a-classement-tables.test.ts`, `f1a-fichier-contrat.test.ts` si la colonne entre au fichier du projet) ; raisons de
`profiles.ts` et entrée de `recovery-fields.ts` si `generateMinutes` ou `publishMinutes` changent de paramètres (attendu : non) ; tout
essai existant devenu faux.

## 4. Instructions

- Essais rouges d'abord : le cas « transcription conservée puis export » et le cas « titulaire écrit seulement dans les rôles » sont
  rouges sur la base.
- Aucune autre colonne ne change de classement sans le dire. Un intervenant vide, un libellé (« 1 », « Salle », « Speaker 2 ») ne crée
  rien. Même correspondance partout.
- Réplication : les colonnes neuves sont sur des tables répliquées ; la valeur voyage avec l'opération d'origine, jamais recalculée au
  rejeu reçu (`callInfo().replaySource === 'received'`), sur le modèle de r2-seance et j4a.

## 5. Recette

- Intégration : VTT importé, brouillon, publication, conservation, export anonymisé → nom absent partout ; régénération après une
  seconde importation → union des intervenants ; rôles du projet et absence → titulaire et délégataire absents ; `given_as` → nom absent ;
  libellés gardés.
- Mutations : constante retirée ; union oubliée ; relevé des rôles retiré. Une à une.
- Voisins : `sav-anon-*`, `mandat-anon-intervenants`, `mandat-r1-sources`, `mandat-r2-seance`, `mandat-j4a-*`, `mandat-j4b-*`,
  `f1a-*`, `migrations-frozen` (rouge attendu : passage).

## 6. Contrat, migration, droit, taille

Aucun contrat (colonnes internes). **Migration** `meetings.0009` (ajout seul). Aucun droit. **Taille : M.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet, puis `npm run typecheck`, `npm run lint:boundaries`,
   `npm run lint:overlaps`.
2. Écris ta note (lignes couvertes, fichiers, commandes et résultats chiffrés, choix à confirmer, passages avec valeurs exactes,
   limites).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
